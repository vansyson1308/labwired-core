# Compatibility

One row is one route. A pass in one route says nothing about another. **MCP smoke** means an automated client opened the server through that route and called the tools. **Client verified** means a person used a signed-in assistant on a Windows PC and completed the whole card.

The Linux column was measured on 2026-12-31 with the CONNECT-05 package (`docs/KET-QUA-05.md`). The Windows CI column was measured on 2026-12-30 with the CONNECT-04 files (`docs/KET-QUA-04.md`); **CONNECT-05 has not run on Windows yet**. "Windows CI" is Windows Server 2025, not a Windows 11 PC.

| Route | Linux, automated | Windows CI, automated | Windows 11 PC, signed in |
|---|---|---|---|
| Direct STDIO, two entries added by Studio: Claude Code, Claude Desktop, Codex | MCP smoke | MCP smoke | NOT_RUN |
| `.mcpb` extension, Claude Desktop Chat | MCP smoke | MCP smoke | NOT_RUN |
| Claude plugin, Claude Code | MCP smoke; the real `claude` command 2.1.358, not signed in, installs it and reports Connected | MCP smoke; the real `claude` command, not signed in, installs it and reports Connected | NOT_RUN |
| Claude plugin, Cowork | NOT_RUN | NOT_RUN | NOT_RUN |
| Codex plugin folder, internal check only | The app server of `codex` 0.180.0 opens it and lists the tools | MCP smoke by an automated client; `codex` itself was not run | NOT_RUN |
| Antigravity plugin | MCP smoke by an automated client; the real `agy` command 1.6.6, not signed in, validates, installs, lists and removes it but does not open the server | MCP smoke by an automated client; `agy` was not run | NOT_RUN |

Not tested: Windows 10, the Microsoft Store package of Claude Desktop, two Windows accounts on one PC.

Not supported: macOS, Windows on Arm, Claude Chat through a plugin (Claude ignores local servers there), cloud sessions, WSL, phones and browsers.
