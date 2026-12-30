# Hardware AI Studio for {{HOST}}

Design a small device, run its firmware in simulation, and inspect how the result changes in 3D.

This plugin connects {{HOST}} to Hardware AI Studio, a desktop app that is already installed on your own Windows computer. The plugin contains no program: only a manifest, one server entry, one skill, this page, the licence and an icon.

{{STATUS}}

## What you need

- 64-bit Windows 11 on an x64 processor. Windows 10 is not tested.
- Hardware AI Studio {{APP}} installed for your Windows account. {{DOWNLOAD}}
- The option **For assistant plugins** turned on in the installer. It adds one Studio folder to your account's Path, which is how the plugin finds Studio.
- {{NEED}}

You do not need Node.js, Git, a compiler, an API key or administrator rights. The Studio window itself is in Vietnamese; tool names and descriptions are in English.

## Install

{{INSTALL}}

Close {{HOST}} completely and open it again. Then ask: *Is Hardware AI Studio connected?*

## Try it

1. "Create a LightDock draft called Desk lamp. Run the light levels 80, 51, 20, 51, 80 with thresholds 40 and 60, and explain why the two 51 readings differ."
2. "On that draft, would the board still fit if the enclosure were 70 mm wide? Only propose the change, do not apply it."
3. "Compare the 40/60 and 45/55 thresholds on the same light levels and show me the samples where the lamp differs."

The assistant works on a draft. Its instructions say not to save or export unless you ask, and your assistant can ask your permission before each tool call; keep that setting on. For plates and parametric parts, Studio itself refuses to save until you approve the drawing in the Studio window. A LightDock has no such lock, so read the request before you allow it.

## How the plugin starts Studio

The server entry runs one command, `hardware-ai-studio-mcp --from {{ROUTE}}`. That command is a small native program that the Studio installer put in Studio's own `bin` folder. It starts the Node.js copy that came with Studio, with Studio's own connection script, and passes messages through standard input and output. It downloads nothing, runs no shell and opens no public port. The bare command name is used because a plugin cannot know your Windows account folder in advance, and because asking you to install Node.js only to find the Node.js inside Studio would make no sense.

Before it starts, the command compares its own files with a receipt the installer wrote, and the connection script compares each Studio file with the installer's list. A changed or missing file stops it. Source: [`apps/connect/native`](https://github.com/vansyson1308/labwired-core) and `apps/connect/mcpb/index.mjs` in the project repository.

## What leaves your computer

CAD, firmware simulation and your drawings stay on your computer. The plugin and Studio send no telemetry. What you type, and the tool results {{HOST}} reads, including project names, dimensions and pictures of the model, go to {{SERVICE}} under the terms of your own account. Folder paths that Studio generates itself are replaced with labels such as `<workspace>` first; text that you type is not changed.

## Limits

- Nominal simulation only. Nothing here was measured on a real board, and light levels are not lux.
- Only the boards, firmware presets and parts that Studio lists. No mains voltage, no safety or manufacturing guarantee.
- A geometry check covers clearance and freedom to move. It does not show by itself that parts are connected well enough to transmit force.
- Use one connection at a time. If Studio is already connected to {{HOST}} from its own connection screen, this plugin shows only `studio_connection_status` and tells you so.

## Something went wrong

| What you see | What to do |
|---|---|
| The server does not start, or the command is not found | Install Studio, or run its installer again with **For assistant plugins** on. Then close {{HOST}} completely and open it again |
| `already-connected` | Studio is connected directly. Keep that and turn this plugin off, or disconnect it in Studio's connection screen |
| `other-route-open` | Another plugin or extension for Studio is open. Turn one of them off |
| Files do not match | Run the Studio installer again. Your drawings are kept |

## Remove

{{REMOVE}}

This leaves Studio and your drawings in place. To remove Studio, use Windows Settings, Apps.

## Licence

MIT, see `LICENSE`. Studio itself includes third-party parts with their own licences, listed in its installation folder.
