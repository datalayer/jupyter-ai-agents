<!--
  ~ Copyright (c) 2024-2025 Datalayer, Inc.
  ~
  ~ BSD 3-Clause License
-->

[![Datalayer](https://images.datalayer.io/legacy/datalayer-25.svg)](https://datalayer.ai)

[![Become a Sponsor](https://img.shields.io/static/v1?label=Become%20a%20Sponsor&message=%E2%9D%A4&logo=GitHub&style=flat&color=1ABC9C)](https://github.com/sponsors/datalayer)

# 🪐 🤖 Jupyter AI Agents

[![Github Actions Status](https://github.com/datalayer/jupyter-ai-agents/workflows/Build/badge.svg)](https://github.com/datalayer/jupyter-ai-agents/actions/workflows/build.yml)
[![PyPI - Version](https://img.shields.io/pypi/v/jupyter-ai-agents)](https://pypi.org/project/jupyter-ai-agents)

🪐 ✨ AI Agents for JupyterLab with 🛠️ MCP tools - Chat interface for intelligent notebook interaction, code execution, and workspace management.

## 💬 Chat Interface

Experience seamless AI-powered assistance directly within JupyterLab through our intuitive chat interface:

![Jupyter AI Agents Chat 1](https://images.datalayer.io/product/jupyter-ai-agents/jupyterlab-example-1.png)

The chat interface is built using [Pydantic AI](https://github.com/pydantic/pydantic-ai) for robust AI agent orchestration and [Vercel AI Elements](https://github.com/vercel/ai-elements) for the user interface components.

### MCP Server Integration

By default, the [Jupyter MCP Server](https://github.com/datalayer/jupyter-mcp-server) is started as a Jupyter server extension, providing access to all Jupyter MCP server tools directly through the chat interface. This enables the AI agent to interact with notebooks, execute code, manage files, and perform various Jupyter operations seamlessly.

![Jupyter AI Agents Chat 2](https://assets.datalayer.tech/jupyter-ai-agents/jupyter-ai-agents-chat-2.png)

### Getting Started with Chat

Currently, we support **Anthropic Claude Sonnet 4.0** as the AI model. To get started:

1. **Set up your environment:**
   ```bash
   export ANTHROPIC_API_KEY='your-api-key-here'
   ```

2. **Install Jupyter AI Agents:**
   ```bash
   pip install jupyter_ai_agents
   pip uninstall -y pycrdt datalayer_pycrdt
   pip install datalayer_pycrdt==0.12.17
   ```

3. **Launch JupyterLab with the required configuration:**
   ```bash
   jupyter lab
   ```

4. **Access the chat interface** through the right panel in JupyterLab.

### Talk to your agent

An application you built and deployed in the Datalayer Agent Studio answers in JupyterLab, in the **AI Agents** panel beside your notebook. This is a preview, off by default: turn on **Talk to your deployed applications (preview)** in **Settings → Settings Editor → Jupyter AI Agents** (`agentChatEnabled`). Off, the panel lists no application and asks Datalayer nothing about them; your runtimes' chat is the same either way.

1. Sign in to Datalayer in the panel, and turn the setting on.
2. In the Studio, open the application's **Ship** tab and turn on **Always on**: JupyterLab talks to the runtime the deployment is kept on.
3. In the panel's picker, pick the application under **Your applications**. One that is paused, not kept always on, or whose runtime is not running is listed with the reason, and cannot be picked; when none can, the panel says what to do.
4. Talk to it. The conversation is a session of the deployment, through the same session API its hosted page uses, in your name. Your Datalayer token goes only to the runtime it is kept on, to Datalayer's Tool Approvals and to the application's item, over HTTPS.

- **Approvals** - when one of its rules says _ask me first_, the request appears in the chat: approve or decline it there.
- **What it did** - under the chat, each tool it called as a line, e.g. `Support Desk → odoo-accounting: odoo_accounting_aged_balance`, and `Support Desk → JupyterLab: host_context` when it read your notebook.
- **Your notebook** - only when the application lets its host pass the page (`deployment.embedded.host.context: [page]` in its Appspec, in the version deployed) and a rule lets `host_context` run: when its agent asks, it gets the open notebook's path, how many cells it has, and its selected cell — the source and the outputs as text (streams, plain text, errors), up to 20,000 characters together. Nothing is read before it asks, and nothing when the application says otherwise.
- **Signed users** - an application that takes only a signed user (`deployment.embedded.host.user: signed`) is opened in JupyterLab with a short user token Datalayer signs for you (fifteen minutes; the panel asks ai-agents for it with your token), sent with each run as `forwardedProps.agent.user_token`. Only the version deployed decides: when the application was saved since, it is not opened until that version is deployed.

### An agent over ACP

A coding agent running on one of your Datalayer runtimes — Claude Code, Codex or any agent that speaks the [Agent Client Protocol](https://agentclientprotocol.com), behind the runtime's Shield — can be driven from the **AI Agents** panel. This is a preview, off by default: turn on **Agent over ACP (preview)** in **Settings → Settings Editor → Jupyter AI Agents** (`acpAgentEnabled`). Off, the panel shows the runtime's chat only.

1. Sign in to Datalayer in the panel, turn the setting on, and pick a runtime.
2. Switch from **Chat** to **Agent over ACP**, pick the agent the runtime serves over ACP, and **Connect**. The panel opens the runtime's `/api/v1/acp/ws/<agent>` and says who you are in its first messages (your Datalayer token is never put in the address).
3. Write a prompt. The agent works in the **runtime's workspace**, shown above the conversation — not in your notebook's own folder.

- **Edits** - each file the agent changes is shown as a unified diff under its tool call, with the lines added and removed.
- **Questions** - when one of the Shield's rules says _ask me first_ (a `git push`, say), the question appears with the rule's sentence: **Approve** or **Reject** answers it. What the rules allow or refuse themselves is not asked: it shows as the agent's tool calls and the Shield's sentences.
- **Cancel** stops the running turn.

Not yet: the runtime's workspace is not the notebook's folder (the files the agent edits are the runtime's); a runtime serves an agent over ACP only when one of its applications runs a harness.

### What's Coming Next

We're actively working on expanding the capabilities of Jupyter AI Agents:

- 🚀 **More LLM Providers**: Integration with additional AI model providers
- ⚙️ **MCP Configuration**: Enhanced MCP server configuration options
- 🔧 **Extended Tool Access**: Chat access to tools from other MCP servers
- 🛠️ **Enhanced Features**: And much more!

Check out our [GitHub Issues](https://github.com/datalayer/jupyter-ai-agents/issues) to see what we're working on. **Contributions are welcome!**

> **Note**: The documentation at https://jupyter-ai-agents.datalayer.tech will be updated soon to reflect the new chat features and capabilities.


<details>
<summary><strong>🖥️ CLI Usage</strong></summary>

## CLI Usage

You can also use Jupyter AI Agents through the command line interface for automated notebook operations.

![Jupyter AI Agents CLI](https://assets.datalayer.tech/jupyter-ai-agent/ai-agent-prompt-demo-terminal.gif)

### Basic Installation

To install Jupyter AI Agents, run the following command:

```bash
pip install jupyter_ai_agents
pip uninstall -y pycrdt datalayer_pycrdt
pip install datalayer_pycrdt==0.12.17
```

Or clone this repository and install it from source:

```bash
git clone https://github.com/datalayer/jupyter-ai-agents
cd jupyter-ai-agents
pip install -e .
```

### JupyterLab Setup

The Jupyter AI Agents can directly interact with JupyterLab. The modifications made by the Jupyter AI Agents can be seen in real-time thanks to [Jupyter Real Time Collaboration](https://jupyterlab.readthedocs.io/en/stable/user/rtc.html). Make sure you have JupyterLab installed with the Collaboration extension:

```bash
pip install jupyterlab==4.4.1 jupyter-collaboration==4.0.2
```

We ask you to take additional actions to overcome limitations and bugs of the pycrdt library. Ensure you create a new shell after running the following commands:

```bash
pip uninstall -y pycrdt datalayer_pycrdt
pip install datalayer_pycrdt==0.12.17
```
### Examples

Jupyter AI Agents provides CLI commands to help your JupyterLab session using **Pydantic AI agents** with **Model Context Protocol (MCP)** for tool integration.

Start JupyterLab, setting a `port` and a `token` to be reused by the agent, and create a notebook `notebook.ipynb`.

```bash
# make jupyterlab
jupyter lab --port 8888 --IdentityProvider.token MY_TOKEN
```

Jupyter AI Agents supports multiple AI model providers (more information can be found on [this documentation page](https://jupyter-ai-agents.datalayer.tech/models/)).

### API Keys Configuration

Set the appropriate API key for your chosen provider:

**OpenAI:**
```bash
export OPENAI_API_KEY='your-api-key-here'
```

**Anthropic:**
```bash
export ANTHROPIC_API_KEY='your-api-key-here'
```

**Azure OpenAI:**
```bash
export AZURE_OPENAI_API_KEY='your-api-key-here'
export AZURE_OPENAI_ENDPOINT='https://your-resource.openai.azure.com'
export AZURE_OPENAI_API_VERSION='2024-08-01-preview'  # optional
```

**Important for Azure OpenAI:** 
- The `AZURE_OPENAI_ENDPOINT` should be just the base URL (e.g., `https://your-resource.openai.azure.com`)
- Do NOT include `/openai/deployments/...` or query parameters in the endpoint
- The deployment name is specified via the `--model-name` parameter
- See `.env.azure.example` for a complete configuration template

**Other providers:**
```bash
export GOOGLE_API_KEY='your-api-key-here'        # For Google/Gemini
export COHERE_API_KEY='your-api-key-here'        # For Cohere
export GROQ_API_KEY='your-api-key-here'          # For Groq
export MISTRAL_API_KEY='your-api-key-here'       # For Mistral
# AWS credentials for Bedrock
export AWS_ACCESS_KEY_ID='your-key'
export AWS_SECRET_ACCESS_KEY='your-secret'
export AWS_REGION='us-east-1'
```

### Model Specification

You can specify the model in two ways:

1. **Using `--model` with full string** (recommended):
   ```bash
   --model "openai:gpt-4o"
   --model "anthropic:claude-sonnet-4-0"
   --model "azure-openai:deployment-name"
   ```

2. **Using `--model-provider` and `--model-name`**:
   ```bash
   --model-provider openai --model-name gpt-4o
   --model-provider anthropic --model-name claude-sonnet-4-0
   ```

Supported providers: `openai`, `anthropic`, `azure-openai`, `github-copilot`, `google`, `bedrock`, `groq`, `mistral`, `cohere`

### Prompt Agent

Create and execute code based on user instructions:

```bash
# Using full model string (recommended)
jupyter-ai-agents prompt \
  --url http://localhost:8888 \
  --token MY_TOKEN \
  --model "anthropic:claude-sonnet-4-0" \
  --path notebook.ipynb \
  --input "Create a matplotlib example"

# Using provider and model name
jupyter-ai-agents prompt \
  --url http://localhost:8888 \
  --token MY_TOKEN \
  --model-provider anthropic \
  --model-name claude-sonnet-4-0 \
  --path notebook.ipynb \
  --input "Create a pandas dataframe with sample data and plot it"
```

![Jupyter AI Agents - Prompt](https://assets.datalayer.tech/jupyter-ai-agent/ai-agent-prompt-demo-terminal.gif)

### Explain Error Agent

Analyze and fix notebook errors:

```bash
jupyter-ai-agents explain-error \
  --url http://localhost:8888 \
  --token MY_TOKEN \
  --model "anthropic:claude-sonnet-4-0" \
  --path notebook.ipynb \
  --current-cell-index 5
```

![Jupyter AI Agents - Explain Error](https://assets.datalayer.tech/jupyter-ai-agent/ai-agent-explainerror-demo-terminal.gif)

### REPL Mode (Interactive)

For an interactive experience with direct access to all Jupyter MCP tools, use the REPL mode:

```bash
jupyter-ai-agents repl \
  --url http://localhost:8888 \
  --token MY_TOKEN \
  --model "anthropic:claude-sonnet-4-0"
```

In REPL mode, you can directly ask the AI to:
- List notebooks in directories
- Read and analyze notebook contents
- Execute code in cells
- Insert new cells
- Modify existing cells
- Install Python packages

Example REPL interactions:

```
> List all notebooks in the current directory
> Create a new notebook called analysis.ipynb
> In analysis.ipynb, create a cell that imports pandas and loads data.csv
> Execute the cell and show me the first 5 rows
> Add a matplotlib plot showing the distribution of the 'age' column
```

The REPL provides special commands:
- `/exit`: Exit the session
- `/markdown`: Show last response in markdown format
- `/multiline`: Toggle multiline input mode (use Ctrl+D to submit)
- `/cp`: Copy last response to clipboard

You can also use a custom system prompt:

```bash
jupyter-ai-agents repl \
  --url http://localhost:8888 \
  --token MY_TOKEN \
  --model "anthropic:claude-sonnet-4-0" \
  --system-prompt "You are a data science expert specializing in pandas and matplotlib."
```

### Prompt Agent

Create and execute code based on user instructions:

```bash
# Using full model string (recommended)
jupyter-ai-agents prompt \
  --url http://localhost:8888 \
  --token MY_TOKEN \
  --model "anthropic:claude-sonnet-4-0" \
  --path notebook.ipynb \
  --input "Create a matplotlib example"

# Using provider and model name
jupyter-ai-agents prompt \
  --url http://localhost:8888 \
  --token MY_TOKEN \
  --model-provider anthropic \
  --model-name claude-sonnet-4-0 \
  --path notebook.ipynb \
  --input "Create a pandas dataframe with sample data and plot it"
```

### Explain Error Agent

Analyze and fix notebook errors:

```bash
jupyter-ai-agents explain-error \
  --url http://localhost:8888 \
  --token MY_TOKEN \
  --model "anthropic:claude-sonnet-4-0" \
  --path notebook.ipynb \
  --current-cell-index 5
```

## Uninstall

### About the Technology

Jupyter AI Agents empowers **AI** models to **interact** with and **modify Jupyter Notebooks**. The agent is equipped with tools such as adding code cells, inserting markdown cells, executing code, enabling it to modify the notebook comprehensively based on user instructions or by reacting to the Jupyter notebook events.

This Agent is **innovative** as it is designed to **operate on the entire Notebook**, not just at the cell level, enabling more comprehensive and seamless modifications.

The Agent can also run separately from the Jupyter server as the communication is achieved through RTC via the [Jupyter NbModel Client](https://github.com/datalayer/jupyter-nbmodel-client) and the [Jupyter Kernel Client](https://github.com/datalayer/jupyter-kernel-client).

```
Jupyter AI Agents <---> JupyterLab
       |
       | RTC (Real Time Collaboration)
       |
Jupyter Clients
```
</details>

## Contributing

### Development install

```bash
# Clone the repo to your local environment
# Change directory to the jupyter_ai_agents directory
# Install package in development mode - will automatically enable
# The server extension.
pip install -e ".[test,lint,typing]"
```

### Running Tests

Install dependencies:

```bash
pip install -e ".[test]"
```

To run the python tests, use:

```bash
pytest
```

### Development uninstall

```bash
pip uninstall jupyter_ai_agents
```

### Packaging the library

See [RELEASE](RELEASE.md).
