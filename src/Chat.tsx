/*
 * Copyright (c) 2024-2025 Datalayer, Inc.
 *
 * BSD 3-Clause License
 */

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Chat as ChatPanel } from '@datalayer/agent-runtimes/lib/chat/Chat';
import { AgentRuntimesClient } from '@datalayer/agent-runtimes/lib/client/AgentRuntimesClient';
import { JupyterReactTheme } from '@datalayer/jupyter-react';
import { ServerConnection } from '@jupyterlab/services';
import type { INotebookTracker } from '@jupyterlab/notebook';
import { Box } from '@datalayer/primer-addons';
import {
  ActionList,
  ActionMenu,
  Button,
  Spinner,
  Text,
} from '@primer/react';
import {
  coreStore,
  iamStore,
  SignInSimple,
} from '@datalayer/core';
import { AiAgentIcon } from '@datalayer/icons-react';

import '../style/index.css';
import { useAIAgentsStore } from './store';
import {
  useNotebookTools,
  type FrontendToolDefinition
} from '@datalayer/agent-runtimes/lib/tools/adapters/agent-runtimes/notebookHooks';
import { useLexicalTools } from '@datalayer/agent-runtimes/lib/tools/adapters/agent-runtimes/lexicalHooks';
import { AppChat } from './AppChat';
import { AcpPanel } from './AcpPanel';
import { ACP_WORDS } from './acpClient';
import {
  APP_CHAT_WORDS,
  type AppChatChoice,
  deploymentChoicesOf,
  deploymentsUrl,
  noneTalkableSentence,
  type NotebookContext,
  notebookContextOf,
  outputsOfModel,
  handleKeyOf,
  type NewestOnly,
  newestOnly,
  pickedHandleOf,
  signedPrefixesOf,
  talkableKeyOf
} from './appChat';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false
    }
  }
});

interface IRuntimePod {
  pod_name: string;
  ingress: string;
  given_name: string;
  environment_name: string;
}

/**
 * Get Jupyter server base URL and token
 */
function getJupyterSettings() {
  const settings = ServerConnection.makeSettings();
  return {
    baseUrl: settings.baseUrl,
    token: settings.token
  };
}

/**
 * Hook to ensure agent exists and is ready
 * Uses the unified agent store for state persistence
 */
function useEnsureAgent(
  baseUrl: string,
  token: string
): {
  isReady: boolean;
  error: string | null;
} {
  const [isChecking, setIsChecking] = useState(true);
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    async function checkAgentStatus() {
      try {
        // Check if agent is available by querying configure endpoint
        const headers: HeadersInit = {
          'Content-Type': 'application/json'
        };
        if (token) {
          headers['Authorization'] = `token ${token}`;
        }

        // Ensure proper URL construction with slash
        const configUrl = baseUrl.endsWith('/')
          ? `${baseUrl}agent_runtimes/configure`
          : `${baseUrl}/agent_runtimes/configure`;

        const response = await fetch(configUrl, {
          method: 'GET',
          headers,
          credentials: 'include'
        });

        if (mounted) {
          if (response.ok) {
            setIsReady(true);
            setError(null);
            setIsChecking(false);
          } else if (response.status === 503) {
            // Agent not available - backend hasn't initialized yet
            setIsReady(false);
            setError(
              'Agent is initializing. Please ensure API keys (ANTHROPIC_API_KEY, OPENAI_API_KEY, etc.) are configured.'
            );
            setIsChecking(false);
          } else {
            const errorText = await response.text().catch(() => 'Unknown error');
            setIsReady(false);
            setError(`Agent status check failed: ${errorText}`);
            setIsChecking(false);
          }
        }
      } catch (err) {
        if (mounted) {
          console.error('[JupyterAIAgents] Error checking agent status:', err);
          const errorMessage = err instanceof Error ? err.message : 'Failed to connect to Jupyter server';
          setIsReady(false);
          setError(errorMessage);
          setIsChecking(false);
        }
      }
    }

    checkAgentStatus();

    return () => {
      mounted = false;
    };
  }, [baseUrl, token]);

  return { isReady: isReady && !isChecking, error };
}

/**
 * The open notebook's selected cell, as an application's agent is given it
 * (STUDIO A-19, D-10): the notebook JupyterLab last had in front, its path,
 * the selected cell's source and its outputs as text, cut by
 * `notebookContextOf`. Read only when the agent asks.
 *
 * @param tracker - JupyterLab's notebook tracker.
 *
 * @returns The notebook, or `undefined` when none is open.
 */
function readActiveNotebook(
  tracker: INotebookTracker | undefined
): NotebookContext | undefined {
  const panel = tracker?.currentWidget;
  if (!panel) {
    return undefined;
  }
  const notebook = panel.content;
  const model = notebook.activeCell?.model;
  // The outputs read one at a time, as far as what is passed: never every
  // output serialized first.
  const outputs = (
    model as unknown as
      | {
          outputs?: {
            readonly length: number;
            get(index: number): { toJSON(): unknown };
          };
        }
      | undefined
  )?.outputs;
  return notebookContextOf({
    path: panel.context.path,
    cells: notebook.widgets.length,
    ...(model
      ? {
          cell: {
            index: notebook.activeCellIndex,
            type: model.type,
            source: model.sharedModel.getSource(),
            outputs: outputsOfModel(outputs)
          }
        }
      : {})
  });
}

/**
 * The folder of the notebook JupyterLab last had in front, sent as an ACP
 * session's cwd (SH-49): the runtime answers with its own workspace, where
 * the harness's paths are.
 *
 * @param tracker - JupyterLab's notebook tracker.
 *
 * @returns The folder, `/` with no notebook open.
 */
function notebookFolderOf(tracker: INotebookTracker | undefined): string {
  const path = tracker?.currentWidget?.context.path ?? '';
  const folder = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
  return `/${folder}`;
}

/**
 * Whether a failure to list the runtimes is the person not being signed in
 * (no token, or IAM refusing it) rather than the listing failing: only
 * that signs them out (STUDIO A-19 review).
 *
 * @param err - What listing the runtimes threw.
 *
 * @returns Whether it is an authentication failure.
 */
function isAuthFailure(err: unknown): boolean {
  if (!iamStore.getState().token) {
    return true;
  }
  const failure = err as
    | { status?: unknown; response?: { status?: unknown } }
    | undefined;
  if (failure?.status === 401 || failure?.response?.status === 401) {
    return true;
  }
  const message = err instanceof Error ? err.message : String(err ?? '');
  return /\b401\b|unauthori[sz]ed/i.test(message);
}

/** Props of {@link Chat}. */
export type ChatProps = {
  /** JupyterLab's notebooks, for what an application's agent may read (A-19). */
  notebookTracker?: INotebookTracker;
  /**
   * Whether the person's deployed applications are listed and talked to
   * (the plugin's `agentChatEnabled` setting, off by default). Off, no
   * deployment is listed, ai-agents is asked nothing and `AppChat` is never
   * mounted.
   */
  appChatEnabled?: boolean;
  /**
   * Whether a runtime's harness can be talked to over ACP (the plugin's
   * `acpAgentEnabled` setting, off by default; SHIELD SH-49). Off, the
   * runtime's chat is all there is.
   */
  acpEnabled?: boolean;
};

/**
 * Chat component that provides necessary context providers
 * Wrapper div ensures proper height propagation in JupyterLab
 */
export const Chat: React.FC<ChatProps> = ({
  notebookTracker,
  appChatEnabled = false,
  acpEnabled = false
}) => {
  const { baseUrl, token } = getJupyterSettings();
  const { isReady, error } = useEnsureAgent(baseUrl, token);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(
    Boolean(iamStore.getState().token)
  );
  const [authError, setAuthError] = useState<string | null>(null);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const [isLoadingRuntimes, setIsLoadingRuntimes] = useState(false);
  const [runtimes, setRuntimes] = useState<IRuntimePod[]>([]);
  const [selectedRuntimePodName, setSelectedRuntimePodName] = useState<
    string | null
  >(null);
  /*
   * The person's deployed applications (STUDIO A-19): each talked to — live,
   * kept always on, on a running runtime — or said why not; null until read.
   */
  const [deployments, setDeployments] = useState<AppChatChoice[] | null>(
    null
  );
  const [deploymentsError, setDeploymentsError] = useState<string | null>(
    null
  );
  const [selectedAppUid, setSelectedAppUid] = useState<string | null>(null);
  // The runtime's chat, or its harness over ACP (SH-49, behind its setting).
  const [runtimeMode, setRuntimeMode] = useState<'chat' | 'acp'>('chat');
  const acpMode = acpEnabled && runtimeMode === 'acp';

  const visibleRuntimes = useMemo(() => {
    const agentRuntimes = runtimes.filter(runtime => {
      const candidate = `${runtime.environment_name} ${runtime.given_name}`;
      return /agent/i.test(candidate);
    });
    return agentRuntimes.length > 0 ? agentRuntimes : runtimes;
  }, [runtimes]);

  const selectedRuntime = useMemo(
    () =>
      visibleRuntimes.find(runtime => runtime.pod_name === selectedRuntimePodName) ??
      null,
    [visibleRuntimes, selectedRuntimePodName]
  );

  /*
   * What is talked to, memoized on a key of it: a refresh answering the same
   * deployments (or an unrelated `refreshSeq`) changes no reference, so the
   * chat open, its fetch and its transcript survive it. The deployment
   * picked is the newest listing's handle (its runtime, agent or version
   * may have changed).
   */
  const talkableKey = talkableKeyOf(deployments ?? []);
  const talkable = useMemo(
    () =>
      (deployments ?? []).flatMap(choice =>
        choice.kind === 'talk' ? [choice.handle] : []
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [talkableKey]
  );
  // The same handle while its own contents are the same: another
  // deployment listed, changed or gone leaves this one's chat as it is.
  const pickedApp = pickedHandleOf(deployments ?? [], selectedAppUid);
  const selectedAppKey = handleKeyOf(pickedApp);
  const selectedApp = useMemo(
    () => pickedApp,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedAppKey]
  );
  const configuration = coreStore.getState().configuration;
  const services = useMemo(
    () => ({
      aiAgentsUrl: configuration.aiAgentsUrl,
      spacerUrl: configuration.spacerUrl
    }),
    [configuration.aiAgentsUrl, configuration.spacerUrl]
  );
  // Where the chat of the application picked sends the person's token, and
  // nowhere else: its own runtime, never another deployment's.
  const signedPrefixes = useMemo(
    () => (selectedApp ? signedPrefixesOf([selectedApp], services) : []),
    [selectedApp, services]
  );
  const readNotebook = useCallback(
    async () => readActiveNotebook(notebookTracker),
    [notebookTracker]
  );
  const iamUser = iamStore.getState().user;
  const appUser = useMemo(
    () => (iamUser?.handle ? { handle: iamUser.handle } : null),
    [iamUser?.handle]
  );

  // The runtime ingress points at the Jupyter server path
  // (`.../jupyter/server/...`). The agent-runtimes server is exposed under
  // `.../agent-runtimes/...` on the same host, so rewrite the path the same way
  // the Datalayer UI does to avoid hitting the Jupyter server (CORS/404).
  const selectedRuntimeEndpoint = useMemo(() => {
    if (!selectedRuntime?.ingress) {
      return undefined;
    }
    return selectedRuntime.ingress.replace(
      '/jupyter/server/',
      '/agent-runtimes/'
    );
  }, [selectedRuntime]);

  const loadCloudRuntimes = useCallback(async () => {
    setIsLoadingRuntimes(true);
    setRuntimeError(null);
    try {
      const token = iamStore.getState().token;
      if (!token) {
        throw new Error('Please sign in to list agent runtimes.');
      }
      // The URLs of the page's configuration, never the built-in prod
      // defaults: against a local plane, defaulting silently lists the
      // runtimes of production.
      const { iamUrl, runtimesUrl, spacerUrl } =
        coreStore.getState().configuration;
      const client = new AgentRuntimesClient({
        token,
        iamUrl,
        runtimesUrl,
        spacerUrl,
      });
      const cloudRuntimes = (await client.listRuntimes()).map((runtime: any) =>
        runtime.rawData()
      );
      setRuntimes(cloudRuntimes);
      if (cloudRuntimes.length === 0) {
        setSelectedRuntimePodName(null);
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to load agent runtimes.';
      setRuntimeError(message);
      throw err;
    } finally {
      setIsLoadingRuntimes(false);
    }
  }, []);

  /*
   * The person's deployments, from ai-agents (A-19). A failure is said in
   * the picker and never stops the runtimes from listing.
   */
  // Only the newest listing is drawn, its error included: one answered after
  // a newer was asked (sign-in, Refresh), or asked before the setting
  // changed (off, or off and on again), is dropped.
  const [listings] = useState<NewestOnly>(newestOnly);
  const listedFor = useRef(appChatEnabled);
  if (listedFor.current !== appChatEnabled) {
    listedFor.current = appChatEnabled;
    listings.invalidate();
  }
  const loadDeployments = useCallback(async () => {
    const authToken = iamStore.getState().token;
    // The live setting, not the one this closure captured: a handler still
    // awaiting when the chat is turned off holds an older closure.
    if (!listedFor.current || !authToken) {
      return;
    }
    const newest = listings.begin();
    try {
      const response = await fetch(
        deploymentsUrl(coreStore.getState().configuration.aiAgentsUrl),
        { headers: { Authorization: `Bearer ${authToken}` } }
      );
      if (!response.ok) {
        let detail = '';
        try {
          const body = (await response.json()) as { detail?: unknown };
          detail = typeof body.detail === 'string' ? body.detail : '';
        } catch {
          // The status says it.
        }
        throw new Error(
          detail ||
            `Listing your applications was refused (${response.status}).`
        );
      }
      const choices = deploymentChoicesOf(await response.json());
      if (!newest()) {
        return;
      }
      setDeployments(choices);
      setDeploymentsError(null);
    } catch (err) {
      if (!newest()) {
        return;
      }
      setDeployments([]);
      setDeploymentsError(
        err instanceof Error ? err.message : 'Listing your applications failed.'
      );
    }
  }, [appChatEnabled, listings]);

  // Turned off: whatever was listed or picked is forgotten.
  useEffect(() => {
    if (!appChatEnabled) {
      setDeployments(null);
      setDeploymentsError(null);
      setSelectedAppUid(null);
    }
  }, [appChatEnabled]);

  // The doorbell of the store: anything that created or terminated a code
  // sandbox — the Datalayer UI plugins do — rings it, and the list reloads.
  const refreshSeq = useAIAgentsStore(state => state.refreshSeq);

  /*
   * The frontend tools of the editor in front of the user.
   *
   * The lab plugin publishes which Datalayer editor is focused; the same
   * hooks the web application's editors use build the tools of that editor
   * — the notebook ones over the notebook store, the document ones over the
   * lexical store, both keyed by the editor's id. Hooks are unconditional,
   * so both are built and the active editor picks; with no Datalayer editor
   * focused the chat carries no editor tools.
   */
  const activeEditor = useAIAgentsStore(state => state.activeEditor);
  const notebookTools = useNotebookTools(
    activeEditor?.kind === 'notebook' ? activeEditor.id : 'jp-ai-agents-idle'
  );
  const documentTools = useLexicalTools(
    activeEditor?.kind === 'document' ? activeEditor.id : 'jp-ai-agents-idle'
  );
  const frontendTools: FrontendToolDefinition[] = !activeEditor
    ? []
    : activeEditor.kind === 'notebook'
      ? notebookTools
      : documentTools;
  useEffect(() => {
    if (!isReady || !isAuthenticated) {
      return;
    }
    // A runtime-list failure is said beside the picker (`runtimeError`); only
    // a refused sign-in signs the person out — the applications stay.
    loadCloudRuntimes().catch(err => {
      if (isAuthFailure(err)) {
        setIsAuthenticated(false);
        setAuthError('Please sign in to list cloud runtimes.');
      }
    });
    void loadDeployments();
  }, [isReady, isAuthenticated, loadCloudRuntimes, loadDeployments, refreshSeq]);

  const handleSignIn = useCallback(async (authToken: string) => {
    setAuthError(null);
    try {
      await iamStore.getState().refreshUserByToken(authToken);
      setIsAuthenticated(true);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Authentication failed.';
      setAuthError(message);
      setIsAuthenticated(false);
      return;
    }
    // Signed in: the runtimes listing failing is said beside the picker, and
    // never signs the person out or hides their applications.
    await loadCloudRuntimes().catch(() => undefined);
    void loadDeployments();
  }, [loadCloudRuntimes, loadDeployments]);

  const handleApiKeySignIn = useCallback(async (apiKey: string) => {
    setAuthError(null);
    try {
      await iamStore.getState().login(apiKey);
      setIsAuthenticated(true);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Token authentication failed.';
      setAuthError(message);
      setIsAuthenticated(false);
      return;
    }
    // Signed in: the runtimes listing failing is said beside the picker, and
    // never signs the person out or hides their applications.
    await loadCloudRuntimes().catch(() => undefined);
    void loadDeployments();
  }, [loadCloudRuntimes, loadDeployments]);

  // Show loading state while initializing
  if (!isReady) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%', width: '100%', overflow: 'hidden' }}>
        <JupyterReactTheme>
          <Box
            sx={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              height: '100%',
              padding: 4,
              textAlign: 'center'
            }}
          >
            {error ? (
              <>
                <Box sx={{ fontSize: 2, fontWeight: 'bold', mb: 2 }}>
                  ⚠️ Agent Not Available
                </Box>
                <Box sx={{ color: 'danger.fg', mb: 3 }}>
                  {error}
                </Box>
                <Box sx={{ fontSize: 1, color: 'fg.muted' }}>
                  Please check the Jupyter server logs and ensure your environment is configured correctly.
                </Box>
              </>
            ) : (
              <>
                <Box sx={{ fontSize: 2, fontWeight: 'bold', mb: 2 }}>
                  🤖 Initializing Agent...
                </Box>
                <Box sx={{ color: 'fg.muted' }}>
                  Connecting to Jupyter AI Agents backend
                </Box>
              </>
            )}
          </Box>
        </JupyterReactTheme>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%', width: '100%', overflow: 'hidden' }}>
        <JupyterReactTheme>
          <Box sx={{ height: '100%', overflow: 'auto' }}>
            <SignInSimple
              title="Jupyter AI Agents"
              description="Sign in with username/password or token to access cloud agent runtimes."
              leadingIcon={<AiAgentIcon size={24} />}
              loginUrl={`${coreStore.getState().configuration.iamUrl}/api/iam/v1/login`}
              onSignIn={(jwtToken: string) => {
                void handleSignIn(jwtToken);
              }}
              onApiKeySignIn={(apiKey: string) => {
                void handleApiKeySignIn(apiKey);
              }}
            />
            {authError && (
              <Box sx={{ px: 3, pb: 3 }}>
                <Text sx={{ color: 'danger.fg', fontSize: 1 }}>{authError}</Text>
              </Box>
            )}
          </Box>
        </JupyterReactTheme>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', width: '100%', overflow: 'hidden' }}>
      <JupyterReactTheme>
        <Box sx={{ height: '100%' }}>
          <QueryClientProvider client={queryClient}>
            <Box
              sx={{
                display: 'flex',
                flexDirection: 'column',
                height: '100%',
                border: '1px solid',
                borderColor: 'border.default',
                borderRadius: 2,
                overflow: 'hidden',
              }}
            >
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 2,
                  p: 2,
                  borderBottom: '1px solid',
                  borderColor: 'border.default',
                  bg: 'canvas.subtle',
                }}
              >
                <ActionMenu>
                  {/* Nothing to pick: the button says so and does not open. */}
                  <ActionMenu.Button
                    disabled={
                      visibleRuntimes.length === 0 &&
                      (deployments ?? []).length === 0
                    }
                  >
                    {selectedApp
                      ? selectedApp.name
                      : selectedRuntime
                        ? selectedRuntime.given_name
                        : 'Select an agent runtime'}
                  </ActionMenu.Button>
                  <ActionMenu.Overlay width="large">
                    <ActionList selectionVariant="single">
                      {/* The person's deployed applications (STUDIO A-19):
                          the ones kept always on and running are picked,
                          the others say why not. */}
                      {deployments && deployments.length > 0 && (
                        <>
                          <ActionList.GroupHeading>
                            {APP_CHAT_WORDS.pickerGroup}
                          </ActionList.GroupHeading>
                          {deployments.map(choice =>
                            choice.kind === 'talk' ? (
                              <ActionList.Item
                                key={choice.handle.uid}
                                selected={choice.handle.uid === selectedAppUid}
                                onSelect={() => {
                                  setSelectedAppUid(choice.handle.uid);
                                  setSelectedRuntimePodName(null);
                                }}
                              >
                                {choice.handle.name}
                                <ActionList.Description variant="block">
                                  {choice.handle.slug
                                    ? `/apps/${choice.handle.slug}`
                                    : choice.handle.target}
                                </ActionList.Description>
                              </ActionList.Item>
                            ) : (
                              <ActionList.Item key={choice.uid} disabled>
                                {choice.name}
                                <ActionList.Description variant="block">
                                  {choice.why}
                                </ActionList.Description>
                              </ActionList.Item>
                            )
                          )}
                          <ActionList.Divider />
                        </>
                      )}
                      <ActionList.GroupHeading>
                        {APP_CHAT_WORDS.runtimesGroup}
                      </ActionList.GroupHeading>
                      {visibleRuntimes.map(runtime => (
                        <ActionList.Item
                          key={runtime.pod_name}
                          selected={runtime.pod_name === selectedRuntimePodName}
                          onSelect={() => {
                            setSelectedRuntimePodName(runtime.pod_name);
                            setSelectedAppUid(null);
                          }}
                        >
                          {runtime.given_name}
                          <ActionList.Description variant="block">
                            {runtime.environment_name} | {runtime.pod_name}
                          </ActionList.Description>
                        </ActionList.Item>
                      ))}
                      {(selectedRuntimePodName || selectedAppUid) && (
                        <>
                          <ActionList.Divider />
                          {/* The same word as the code sandbox dialog: letting
                              go of the agent, not cancelling the menu. */}
                          <ActionList.Item
                            variant="danger"
                            onSelect={() => {
                              setSelectedRuntimePodName(null);
                              setSelectedAppUid(null);
                            }}
                          >
                            Unassign
                            <ActionList.Description variant="block">
                              Let go of this agent; the chat waits for another.
                            </ActionList.Description>
                          </ActionList.Item>
                        </>
                      )}
                    </ActionList>
                  </ActionMenu.Overlay>
                </ActionMenu>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Button
                    size="small"
                    variant="invisible"
                    onClick={() => {
                      void loadCloudRuntimes();
                      void loadDeployments();
                    }}
                  >
                    Refresh
                  </Button>
                </Box>
              </Box>

              {/* Said beside the picker whatever else shows: loading,
                  runtimes or none, a deployment picked or not. */}
              {deploymentsError && (
                <Box sx={{ px: 2, py: 1 }}>
                  <Text sx={{ color: 'danger.fg', fontSize: 0 }}>
                    {APP_CHAT_WORDS.listFailed}: {deploymentsError}
                  </Text>
                </Box>
              )}
              {deployments !== null &&
                !deploymentsError &&
                noneTalkableSentence(deployments) && (
                  <Box sx={{ px: 2, py: 1 }}>
                    <Text sx={{ color: 'fg.muted', fontSize: 0 }}>
                      {noneTalkableSentence(deployments)}
                    </Text>
                  </Box>
                )}
              {selectedApp ? (
                <AppChat
                  // A new conversation for each deployment picked, or when
                  // where it is kept changes; the same listing keeps it.
                  key={`${selectedApp.uid} ${selectedApp.version} ${selectedApp.url} ${selectedApp.agentId}`}
                  handle={selectedApp}
                  services={services}
                  token={iamStore.getState().token}
                  prefixes={signedPrefixes}
                  user={appUser}
                  readNotebook={readNotebook}
                />
              ) : isLoadingRuntimes ? (
                <Box
                  sx={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flex: 1,
                    gap: 2,
                  }}
                >
                  <Spinner />
                  <Text sx={{ color: 'fg.muted', fontSize: 1 }}>
                    Loading agent runtimes...
                  </Text>
                </Box>
              ) : runtimeError ? (
                <Box sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <Text sx={{ color: 'danger.fg', fontSize: 1 }}>{runtimeError}</Text>
                  {talkable.length > 0 && (
                    <Text sx={{ color: 'fg.muted', fontSize: 1 }}>
                      {`Pick one of ${APP_CHAT_WORDS.pickerGroup.toLowerCase()} above to talk to it.`}
                    </Text>
                  )}
                </Box>
              ) : visibleRuntimes.length === 0 ? (
                <Box sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <Text sx={{ color: 'fg.muted', fontSize: 1 }}>
                    {talkable.length > 0
                      ? `Pick one of ${APP_CHAT_WORDS.pickerGroup.toLowerCase()} above to talk to it.`
                      : 'No agent runtimes available for this account.'}
                  </Text>
                </Box>
              ) : !selectedRuntime ? (
                <Box sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <Text sx={{ color: 'fg.muted', fontSize: 1 }}>
                    Select an agent runtime to enable chat.
                  </Text>
                  {/* The agents, right where the choice is asked for: one
                      row and one button each, so picking one is a click
                      rather than a trip to the dropdown above. */}
                  {visibleRuntimes.map(runtime => (
                    <Box
                      key={runtime.pod_name}
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 2,
                        p: 2,
                        border: '1px solid',
                        borderColor: 'border.default',
                        borderRadius: 2,
                      }}
                    >
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Text
                          sx={{
                            display: 'block',
                            fontSize: 1,
                            fontWeight: 'semibold',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                          title={runtime.pod_name}
                        >
                          {runtime.given_name}
                        </Text>
                        <Text
                          sx={{
                            display: 'block',
                            fontSize: 0,
                            color: 'fg.muted',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {runtime.environment_name}
                        </Text>
                      </Box>
                      <Button
                        size="small"
                        onClick={() => {
                          setSelectedRuntimePodName(runtime.pod_name);
                        }}
                      >
                        Use
                      </Button>
                    </Box>
                  ))}
                </Box>
              ) : !selectedRuntimeEndpoint ? (
                <Box sx={{ p: 3 }}>
                  <Text sx={{ color: 'danger.fg', fontSize: 1 }}>
                    Selected runtime has no ingress URL. Please choose another runtime.
                  </Text>
                </Box>
              ) : (
                <Box sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
                  {acpEnabled && (
                    <Box sx={{ display: 'flex', gap: 1, px: 2, pt: 2 }}>
                      <Button
                        size="small"
                        variant={acpMode ? 'invisible' : 'default'}
                        onClick={() => setRuntimeMode('chat')}
                      >
                        Chat
                      </Button>
                      <Button
                        size="small"
                        variant={acpMode ? 'default' : 'invisible'}
                        onClick={() => setRuntimeMode('acp')}
                      >
                        {ACP_WORDS.mode}
                      </Button>
                    </Box>
                  )}
                  {acpMode ? (
                    <AcpPanel
                      // A new connection for each runtime picked.
                      key={selectedRuntimeEndpoint}
                      runtimeUrl={selectedRuntimeEndpoint}
                      token={iamStore.getState().token ?? ''}
                      cwd={notebookFolderOf(notebookTracker)}
                    />
                  ) : (
                  <Box sx={{ flex: 1, minHeight: 0 }}>
                    <ChatPanel
                      protocol="vercel-ai"
                      baseUrl={selectedRuntimeEndpoint}
                      authToken={iamStore.getState().token}
                      agentId="default"
                      height="100%"
                      frontendTools={frontendTools}
                      // The chat sits in a JupyterLab sidebar, next to the
                      // panels of the application: it wears the theme of the
                      // lab (the JupyterReactTheme above), not its own — the
                      // internal boundary would restyle it as the web
                      // application.
                      disableInternalJupyterTheme
                      showModelSelector={true}
                      showToolsMenu={true}
                      showInformation={false}
                      showTokenUsage={false}
                      showToolApprovalBanner={false}
                      suggestions={[
                        {
                          title: 'Get started',
                          message: 'What can you help me with?',
                        },
                        {
                          title: 'Notebook help',
                          message: 'Can you help me with my Jupyter notebook?',
                        },
                      ]}
                    />
                  </Box>
                  )}
                </Box>
              )}
            </Box>
          </QueryClientProvider>
        </Box>
      </JupyterReactTheme>
    </div>
  );
};
