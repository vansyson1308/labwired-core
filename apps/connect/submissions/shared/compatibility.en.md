# Compatibility

One column is one route. A pass in one route says nothing about another. Levels: **MCP smoke** means an automated client opened the server through that route and called the tools. **Client verified** means a person used a signed-in assistant on a Windows computer and completed the whole card.

Measured on 2026-12-30, build and hashes in the evidence folder of the handoff.

| Route | Linux, automated | Wine, automated | Windows CI | Windows PC with a signed-in assistant |
|---|---|---|---|---|
| Direct STDIO, two entries added by Studio | MCP smoke | not run | MCP smoke on the CONNECT-02 build only | NOT_RUN |
| `.mcpb` extension, Claude Desktop Chat | MCP smoke | not run | MCP smoke on the CONNECT-02 build only | NOT_RUN |
| Claude plugin, Claude Code | MCP smoke; the real `claude` command 2.1.358, not signed in, installs it and reports Connected | launcher only | NOT_RUN | NOT_RUN |
| Claude plugin, Cowork | NOT_RUN | NOT_RUN | NOT_RUN | NOT_RUN |
| Codex, local MCP | MCP smoke; `codex` 0.180.0, not signed in | not run | MCP smoke on the CONNECT-02 build only | NOT_RUN |
| Codex plugin folder, internal check | the app server of `codex` 0.180.0 opens it and lists 39 tools | not run | NOT_RUN | NOT_RUN |
| Antigravity plugin | NOT_RUN: the `agy` command could not be downloaded in the build environment. An automated client opened the server from the plugin's `mcp_config.json`: MCP smoke | launcher only | NOT_RUN | NOT_RUN |

Not supported: macOS, Windows on Arm, Claude Chat through a plugin (Claude ignores local servers there), cloud sessions, WSL, phones and browsers.
