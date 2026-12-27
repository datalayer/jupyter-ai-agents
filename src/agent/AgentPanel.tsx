/*
 * Copyright (c) 2024-2025 Datalayer, Inc.
 *
 * BSD 3-Clause License
 */

/*
 * Copyright (c) 2023-2026 Datalayer, Inc.
 *
 * BSD 3-Clause License
 */

/**
 * The agent workspace in a JupyterLab side panel.
 *
 * The third front-end, and the one that tests whether the extension points are
 * interfaces or wishful thinking: the same shell, the same plugins, a different
 * host — with only two things replaced, both of them implementations of
 * contracts the workspace already had.
 *
 * JupyterLab owns the providers here, as every host does (§3.5), so this file
 * mounts a theme and hands the workspace a reactor. It asks for the `panel`
 * layout because a side panel is a column, not a page.
 *
 * @module agent/AgentPanel
 */

import type { JSX } from 'react';
import { useEffect, useMemo } from 'react';
import { ReactWidget } from '@jupyterlab/apputils';
import type { JupyterFrontEnd } from '@jupyterlab/application';
import type { INotebookTracker } from '@jupyterlab/notebook';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { JupyterReactTheme } from '@datalayer/jupyter-react';
import { useReactor } from '@datalayer/reactor/react';
import {
  A2uiPlugin,
  AgentsPlugin,
  ChatPlugin,
  AGENTS_PLUGIN_NAME,
  AgentWorkspace,
  ModelsPlugin,
  buildAgentReactor,
  type AgentsOutput,
} from '@datalayer/agent-runtimes';
import { jupyterLabPlugins } from './plugin';

const queryClient = new QueryClient();

function AgentPanelContent({
  app,
  notebookTracker,
  serverUrl,
}: {
  app: JupyterFrontEnd;
  notebookTracker: INotebookTracker;
  serverUrl: string;
}): JSX.Element {
  const reactor = useMemo(
    () =>
      buildAgentReactor([
        ChatPlugin,
        AgentsPlugin,
        ModelsPlugin,
        A2uiPlugin,
        ...jupyterLabPlugins(app, notebookTracker, serverUrl),
      ]),
    [app, notebookTracker, serverUrl],
  );
  useReactor(reactor);

  useEffect(() => {
    const sandbox = reactor.getOutput<AgentsOutput>(
      AGENTS_PLUGIN_NAME,
    )?.sandbox;
    // JupyterLab's services are already running, so this connects immediately
    // rather than booting anything.
    return sandbox?.connect();
  }, [reactor]);

  return (
    <QueryClientProvider client={queryClient}>
      <AgentWorkspace
        serverUrl={serverUrl}
        agentId="default"
        reactor={reactor}
        manageReactor={false}
        layout="panel"
      />
    </QueryClientProvider>
  );
}

/** The side-panel widget. */
export class AgentWidget extends ReactWidget {
  constructor(
    private readonly app: JupyterFrontEnd,
    private readonly notebookTracker: INotebookTracker,
    private readonly serverUrl: string,
  ) {
    super();
    this.addClass('jp-agent-container');
    this.id = 'jupyter-agent';
    this.title.caption = 'Agent';
    this.title.closable = true;
  }

  render(): JSX.Element {
    return (
      <JupyterReactTheme>
        <AgentPanelContent
          app={this.app}
          notebookTracker={this.notebookTracker}
          serverUrl={this.serverUrl}
        />
      </JupyterReactTheme>
    );
  }
}

export default AgentWidget;
