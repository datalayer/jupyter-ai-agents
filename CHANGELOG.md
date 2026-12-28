<!--
  ~ Copyright (c) 2024-2025 Datalayer, Inc.
  ~
  ~ BSD 3-Clause License
-->

# Changelog

## 1.0.11

- `jupyter-collaboration` is no longer a dependency: only the JupyterLab example uses it, and it moves to the `example` extra. Installed beside `jupyter-server-nbmodel`, its `rtc` content provider took the notebook factory, and the Loro notebook plugin failed to activate (`Cannot change content provider on factory with an existing provider: rtc`).
- `jupyter-nbmodel-client[yjs]` is a declared dependency: the notebook tools use its Yjs client (`pycrdt`), which `jupyter-collaboration` used to bring.

## 1.0.10

- The extension loads in JupyterLab again: the A2UI packages follow agent-runtimes (`@a2ui/web_core` and `@a2ui/react` 0.12.0, `@a2ui/markdown-it` 0.2.0). 1.0.9 bundled `@a2ui/web_core` 0.10.7 under agent-runtimes code written for 0.12, and the extension failed on start (`t is not iterable`).
- The yarn resolutions pin React 18.3.1 again: yarn builds the extension, which runs on JupyterLab's React 18. npm ignores resolutions, so the docs and examples keep React 19.2.8 through overrides.
- `@datalayer/agent-runtimes` ^1.14.17.

## 1.0.9

- The ACP panel hangs up the previous connection before reconnecting: a late close from it no longer replaces the new conversation or disables Send.
- The application chat stays open when another deployment changes, and the person's token is signed only for the selected application's runtime.
- Overlapping deployment listings: only the newest request is drawn, results and errors alike.
- File diffs trim what is unchanged first and stay bounded on large files.
- The release runs the Jest suites beside pytest before anything is built or published.
- The source archive leaves out `node_modules` and yarn's files at any depth: the 1.0.8 release stopped on its own check and published nothing.

## 1.0.8

- The source archive carries no build leftovers: yarn's cache made the 1.0.7 sdist 860 MB, which PyPI refused (the 1.0.7 wheel was published). The release job checks the size of both files.

## 1.0.7

### Security

- `/agent_runtimes/chat` asks for a signed-in Jupyter user (403 otherwise): up to 1.0.6 it answered without authentication and drove the server's agent. Every route of the extension is checked by a test.
- The extension no longer turns off the Jupyter Server's XSRF check for the whole server.

### Features

- Talk to a deployed application's agent in the AI Agents panel (`agentChatEnabled`, off by default).
- An agent over ACP in the AI Agents panel (`acpAgentEnabled`, off by default).

### Changes

- A Datalayer document is a `.docs` file (`.dlex` is retired).
- Depends on `@datalayer/agent-runtimes` ^1.13.86.
- Depends on `agent-runtimes` >=1.14.9 (its chat routes ask for a signed-in user), so Python 3.11 or later.
- The LangChain leftovers are removed: the FastAPI example and the Anthropic integration test (both imported modules that no longer exist), the `github-copilot` provider (it needed the LangChain Copilot package; pydantic-ai has no such provider) and their docs.
- Released from a tag by plain jobs (`.github/workflows/release.yaml`), built with `jlpm`; the Jupyter Releaser is gone.
