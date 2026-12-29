# Connection guide

Hardware AI Studio is Mạch Lab (simulation) and CAD3D (3D models), running on your Windows computer. You talk to it through the AI app you are signed in to, which calls Studio over MCP.

## What you need

Windows 10 or 11 x64; Codex, Claude Desktop, Codex CLI or Claude Code CLI, signed in; and permission to use local tools. No API key and no administrator rights.

## Install and connect

Open the connect page, choose your app, read the prompt, then open the app or copy the prompt. You press Enter and approve each request yourself.

With the package unzipped you can also do it yourself: double-click `Cai-dat.cmd` and use the menu (in Vietnamese), or run:

| Task | Command | Notes |
|---|---|---|
| Install | `Cai-dat.cmd install` | This account only. Safe to run again |
| Connect | `Cai-dat.cmd connect codex` | Or `desktop`, `claude`. Shows a preview and asks before it edits a file |
| Verify | `Cai-dat.cmd verify codex` | Really calls both servers, creates no project |
| Disconnect | `Cai-dat.cmd disconnect codex` | Removes only Studio’s two entries |
| Previous version | `Cai-dat.cmd rollback` | Close the AI apps that use Studio first |
| Uninstall | `Cai-dat.cmd uninstall` | Keeps your drawings |

Codex does not need the `codex` command: the installer adds two entries to `config.toml` after you see and accept the change. Comments and other entries stay, and a backup is made.

For Chat in Claude Desktop, install Studio first, then add `Hardware-AI-Studio.mcpb`. The extension downloads and installs nothing; it finds the installed Studio, checks its hashes and only then opens it. If the two MCP entries are already there, the extension steps aside so no tool appears twice.

## After connecting

Quit the AI app completely, open it again, start a new session and paste the “Check” sentence from the page. Only that answer tells you whether it is connected. With Studio open, both `dataFolder` and `workbench.url` in the answer must match Studio’s Connect screen.

## Your data

CAD and simulation run on your computer. What you type, pictures you add and tool results may be sent to your AI provider. Drawings are kept in `%LOCALAPPDATA%\HardwareStudioAI\workspaces\v1`.

## If something is blocked

If Windows, the browser or your organization blocks a step, stop and copy the exact message. Do not turn off Defender, SmartScreen or a policy. This version is not signed.
