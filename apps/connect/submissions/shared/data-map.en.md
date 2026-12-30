# Data map

What Studio and the plugin handle, where it stays, and what leaves the computer. Checked against the CAD agent's contract v2 (`dataDirPolicy`, launch and session sections) and Studio's own code.

| Data | Where it is | Leaves the computer? |
|---|---|---|
| Projects, drafts, revisions, approvals, traces | `%LOCALAPPDATA%\HardwareStudioAI\workspaces\v1\cad` | Only the parts returned by a tool the assistant called |
| Exported review packages | The export folder the user set in Studio | No, unless the user sends them |
| Firmware simulation and CAD solving | Local processes, no network | No |
| Tool results: project names, ids and hashes, dimensions, findings, simulated samples, rendered pictures | Passed over standard input and output to the assistant app | **Yes, to the assistant's provider**, under the user's own account terms |
| What the user types to the assistant | The assistant app | **Yes, to the assistant's provider.** Studio does not see it, except the arguments of the tools it receives |
| Local address and run id of the open Studio page | Returned by `cad_capabilities`, so that the assistant can point the user to the same window | Yes, as part of that tool result. It is a loopback address and is useless from another computer |
| Browser page key of the Studio window | Files `app.key`, `app.port`, `app.lock` in the store | No. No tool returns the key |
| Folder of the CAD store, export folder, folder of the app | Shown in Studio on this computer | No, not by the app itself. Before a result reaches the assistant app, these paths are replaced by the labels `<workspace>`, `<exports>` and `<app>` (rules: `hsa.agent-view.v1`). A path that the user types, or puts in the name or the notes of a project, is content and is passed on unchanged |
| Install logs | `%LOCALAPPDATA%\HardwareStudioAI\nhat-ky-cai` | No |
| Connection slip: time, route, assistant name | `%LOCALAPPDATA%\HardwareStudioAI\cua-noi`, removed when the connection closes | No |
| Telemetry, crash reports, usage statistics | None exist | No |
| Account names, tokens, API keys | Never asked for, never read | No |

Studio listens only on the loopback address `127.0.0.1`. It has no account system, no update check and no download step after installation.

This covers the plugins, the `.mcpb` extension and the direct entries that Studio adds from version 0.1.0 of the CONNECT-04 line. A direct entry added by an older build still starts the CAD server without this step; Studio marks it and offers to replace it.
