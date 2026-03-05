# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repository Layout

This repo contains two directories:

- `cli_project/` — Starter template with `TODO` stubs in `mcp_server.py` and `mcp_client.py`
- `cli_project_COMPLETE/` — Fully working reference implementation

When helping complete `cli_project`, use `cli_project_COMPLETE` as the reference.

## Running the App

All commands run from inside either project directory (e.g., `cd cli_project_COMPLETE`).

```bash
# Install dependencies (uv is the package manager)
uv venv && source .venv/bin/activate
uv pip install -e .

# Run
uv run main.py

# Or with pip
python -m venv .venv && source .venv/bin/activate
pip install anthropic python-dotenv prompt-toolkit "mcp[cli]==1.8.0"
python main.py
```

`.env` must exist with:
```
ANTHROPIC_API_KEY="your-key"
CLAUDE_MODEL="claude-sonnet-4-5"
USE_UV=1
```

There are no automated tests or lint commands.

## Architecture

The app is a CLI chatbot with MCP (Model Context Protocol) integration for document tools.

**Startup flow** (`main.py`):
1. Loads `.env`, creates `Claude` API client
2. Spawns `mcp_server.py` as a subprocess via `MCPClient` (stdio transport)
3. Initializes `CliApp` → `CliChat` → starts the prompt loop

**Core components:**

| File | Role |
|------|------|
| `core/claude.py` | Thin wrapper around Anthropic SDK; handles tool-use loop and extended thinking |
| `core/chat.py` | Base class managing message history and the tool-use iteration loop |
| `core/cli_chat.py` | Extends `Chat`; resolves `@doc` references and `/command doc_id` syntax before sending to Claude |
| `core/cli.py` | `prompt_toolkit` UI: tab-completion for `/commands` and `@docs`, key bindings, async input |
| `core/tools.py` | `ToolManager` aggregates tools from all MCP clients; routes `tool_use` blocks back to the right client |
| `mcp_client.py` | Wraps MCP `ClientSession`; exposes `list_tools`, `call_tool`, `list_prompts`, `get_prompt`, `read_resource` |
| `mcp_server.py` | FastMCP server with tools (`read_doc_contents`, `edit_document`), resources (`list_docs`, `fetch_doc`), and a `format` prompt |

**Tool-use loop** (in `core/chat.py`): Claude returns `tool_use` blocks → `ToolManager` dispatches to the appropriate `MCPClient` → results are appended as `tool_result` messages → loop continues until Claude returns a plain text response.

**Document system**: Documents are stored in-memory in `mcp_server.py` as a dict. The MCP server exposes them as resources; `CliChat` fetches them and injects content into the user message before calling Claude.
