# Data map

What Studio and the plugin handle, where it stays, and what leaves the computer. Checked against the CAD agent's contract v2 (`dataDirPolicy`, launch and session sections) and Studio's own code.

| Data | Where it is | Leaves the computer? |
|---|---|---|
| Projects, drafts, revisions, approvals, traces | `%LOCALAPPDATA%\HardwareStudioAI\workspaces\v1\cad` | Only the parts returned by a tool the assistant called |
| Pictures the user brings in, and the links between a picture and its project. After the projects, this is the most sensitive data here | `…\workspaces\v1\ban-ve` and `lien-ket.json` | Studio sends nothing. The assistant gets a picture only when the user attaches it or opens the assistant in that folder |
| Original firmware traces and re-checks of exported packages | `…\workspaces\v1\trace-goc`, `kiem-ho-so.json` and `ho-so-kiem` | No |
| Exported review packages | The export folder the user set in Studio | No, unless the user sends them |
| Firmware simulation and CAD solving | Local processes, no network | No |
| Tool results: project names, ids and hashes, dimensions, findings, simulated samples, rendered pictures | Passed over standard input and output to the assistant app | **Yes, to the assistant's provider**, under the user's own account terms |
| What the user types to the assistant | The assistant app | **Yes, to the assistant's provider.** Studio does not see it, except the arguments of the tools it receives |
| Local address and run id of the open Studio page | Returned by `cad_capabilities`, so that the assistant can point the user to the same window | Yes, as part of that tool result. It is a loopback address and is useless from another computer |
| Browser page key of the Studio window | Files `app.key`, `app.port`, `app.lock` in the store | No. No tool returns the key |
| Folder of the CAD store, export folder, folder of the app | Shown in Studio on this computer | No, not by the app itself. Before a result reaches the assistant app, these paths are replaced by the labels `<workspace>`, `<exports>` and `<app>` (rules: `hsa.agent-view.v1`). A path that the user types, or puts in the name or the notes of a project, is content and is passed on unchanged |
| Install logs, newest 20 kept | `%LOCALAPPDATA%\HardwareStudioAI\nhat-ky-cai` | No |
| Session log and sample projects, one `phien-…` folder per start, kept until the user deletes them. **The log has real folder paths**, with the Windows account name, and the CAD server's own messages | `%LOCALAPPDATA%\HardwareStudioAI\phien-…` | No |
| Error page, written only when Studio cannot open | `%TEMP%\hardware-studio-loi.html` | No |
| Backups, kept until the user deletes them: the drawing store before an update, and the assistant's own settings file before Studio adds or removes its two entries. **That file can contain keys the user entered for other tools** | `%LOCALAPPDATA%\HardwareStudioAI\sao-luu`, readable by this Windows account only | No |
| Connection slip: time, route, assistant name | `%LOCALAPPDATA%\HardwareStudioAI\cua-noi`, removed when the connection closes | No |
| Telemetry, crash reports, usage statistics | Studio makes none. Windows may write its own crash dump under its own settings; Studio does not read or send it | No |
| Tokens, API keys | Never asked for and never used. The settings file of an assistant is read only to add, check or remove Studio's two entries, and is copied to the backup above first | No |

Studio listens only on the loopback address `127.0.0.1`. It has no account system, no update check and no download step after installation.

Logs and the error page are for the user. If someone asks for them, the user should read them first and remove the paths; the report on Studio's own check page has none.

This covers the plugins, the `.mcpb` extension and the direct entries that Studio adds from version 0.1.0 of the CONNECT-04 line. A direct entry added by an older build still starts the CAD server without this step; Studio marks it and offers to replace it.
