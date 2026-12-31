# Troubleshooting

Ask the assistant to call `studio_connection_status` first. It always answers, even when Studio is missing.

| Status or symptom | Meaning | What to do |
|---|---|---|
| No tools at all, "command not found", or the server failed to start | The assistant cannot find `hardware-ai-studio-mcp` on Path | Run the installer again with **For assistant plugins** on. Quit the assistant completely, also from the icon near the clock, then open it again: an app that was open keeps the old Path |
| `not-installed` | The connection program runs, but Studio is not installed for this Windows account | Install Studio for this account |
| `already-connected` | Studio's own connection screen has already connected this assistant | Keep it and turn the plugin off, or disconnect it in Studio |
| `other-route-open` | The `.mcpb` extension or another plugin route is open in the same assistant | Turn one of them off and restart the assistant |
| `blocked`, files do not match | A Studio file is missing or was changed | Run the installer again. Drawings are kept |
| `partial` | One of the two local servers did not open | Read `say`. Close other Studio windows and try again |
| `approval_required` | A plate or parametric project has not been approved by you | Open the Studio window, look at the drawing and approve it there |
| `conflict` | The project changed after the assistant last read it | Ask the assistant to open the project again |
| The Studio window shows no 3D for a second or two | The browser restarted its graphics on first use | Wait; the page redraws by itself |
| The browser or Windows warns about the installer | It is unsigned, or signed but new | Stop and compare the SHA-256 with the owner's value. Do not turn off protection |
| The assistant runs in the cloud, in WSL or on another computer | It cannot reach programs on this Windows account | Use a session that runs on this computer |

To report a problem, use the report button in Studio's check screen. It lists versions and results, without paths, names or drawings. Read it before you send it.
