# Request: eligibility for a local MCP plugin

**Draft for the owner to send. Not sent.** Fill in the bracketed fields yourself. Do not put an Organization ID in this repository.

**To:** [your OpenAI representative] · **From:** [name, role, verified organization] · **Date:** [ ]

I would like to know whether I, as an individual developer, can be approved to submit a desktop-only plugin with a local MCP server, as described in your [desktop-only documentation](https://developers.openai.com/plugins/deploy/desktop-only).

**Purpose.** Hardware AI Studio lets a person design a small device, run its firmware in simulation, and inspect how the result changes in 3D. The CAD kernel, the simulator and the drawings are on the person's own computer, which is why the server is local. We do not want to move drawings to a cloud service.

**System.** Windows 11, x64. No macOS build.

**Connection.** One MCP server over stdio. No listening port for the plugin, no tunnel, no remote server. The Studio window is served on `127.0.0.1` only.

**Runtime and dependencies.** Studio is a separate per-user installation of about [size of the final signed installer], with its own Node.js, CAD programs and compiled firmware. The plugin itself is eight small text and image files.

**Write access.** 39 tools: 27 read only, 12 write. Writes go to Studio's own store or to the export folder the user chose. No tool deletes a project, takes a command, uploads firmware or reaches the internet.

**Safeguards.** Titles and read-only hints on every tool; changes are proposed before they are applied; plates and parametric parts cannot be saved until the user approves them in the Studio window; files are compared with recorded hashes before the server starts; no telemetry, no credentials.

**Demonstration.** [HTTPS address of the recording, once the owner has published it.] We can also run it live.

**Our questions**

1. Can an individual developer be eligible, and which steps lead to being on the allowlist?
2. Your documentation says to include the server and its dependencies in the package. Our server needs a CAD kernel and a simulator. May the plugin depend on a separately installed, signed Windows application, or must everything be in the package? Is there a size limit?
3. If it must be in the package, may the package contain signed `.exe` files, and where may the server keep user data?
4. Guideline 3.2 asks for plugins that suit users aged 13 to 17. We offer this edition to adults aged 18 and over because it is a prototyping tool; it has no mature content. Is that acceptable, or does it make the plugin ineligible?
5. Which reviewer environment do you use on Windows, and may the installer be part of the review?

We are not claiming any partnership, and we have not submitted anything.
