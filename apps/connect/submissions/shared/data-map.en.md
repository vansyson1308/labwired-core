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
| Folder of the CAD store | `cad_capabilities` returns it as `dataFolder` | **Yes, as part of that tool result.** It normally contains the Windows account name |
| Install logs | `%LOCALAPPDATA%\HardwareStudioAI\nhat-ky-cai` | No |
| Connection slip: time, route, assistant name | `%LOCALAPPDATA%\HardwareStudioAI\cua-noi`, removed when the connection closes | No |
| Telemetry, crash reports, usage statistics | None exist | No |
| Account names, tokens, API keys | Never asked for, never read | No |

Studio listens only on the loopback address `127.0.0.1`. It has no account system, no update check and no download step after installation.

**Open point for the owner:** `dataFolder` lets the assistant tell the user where the drawings are, but it carries the Windows account name to the assistant's provider. Removing it is a change in the CAD program, which belongs to the CAD agent. Until that is decided, the privacy text says so plainly.
