# Connection guide

Hardware AI Studio is Mạch Lab (simulation) and CAD3D (3D models), running on your Windows computer. You talk to it through the AI app you are signed in to, which calls Studio over MCP.

## What you need

Windows 10 or 11 x64; Codex (part of the ChatGPT app for Windows), Claude Desktop, Codex CLI or Claude Code CLI, signed in; and permission to use local tools. No API key and no administrator rights.

## Install and connect

1. Download the installer, compare its SHA-256 with the one you received through another channel, and unzip it into a new folder.
2. Open `Cai-dat.cmd`, type 1 and press Enter. When Studio is installed it opens in your browser.
3. Go to Kết nối (Connect) and press “Nối Codex” or “Nối Claude Desktop”. Review the two entries, then agree.
4. Quit the AI app completely, open it again and start a new chat.
5. In Studio, press “Bắt đầu thử” (Start the trial). You paste one sentence to your assistant and send it yourself; Studio checks the result and shows both 51 readings.

No terminal, Git, Node or API key. Next time, open Studio from the Start menu. The app itself is in Vietnamese.

The Connect screen has five levels: installed, configured, both servers respond, right store verified, trial run. Each has its own evidence. The last two are reached only when your own assistant has changed the trial draft in this store.

If you prefer commands:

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

## If your assistant opens another store

Press “Trợ lý không thấy bản nháp” (the assistant cannot see the draft) on the Connect screen and follow the steps there. Do not ask for a new drawing. On Windows two different stores can show the same folder path, so only the trial draft can tell.

## Your data

CAD and simulation run on your computer. What you type, pictures you add and tool results may be sent to your AI provider. Drawings are kept in `%LOCALAPPDATA%\HardwareStudioAI\workspaces\v1`.

## If something is blocked

If Windows, the browser or your organization blocks a step, stop and copy the exact message. Do not turn off Defender, SmartScreen or a policy. This version is not signed.
