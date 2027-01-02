# About the command in `.mcp.json`

```json
{ "mcpServers": { "studio": { "command": "hardware-ai-studio-mcp", "args": ["--from", "claude"] } } }
```

**What it is.** A native Windows program of about 400 lines of Rust, `hardware-ai-studio-mcp.exe`, that the Hardware AI Studio installer puts in `%LOCALAPPDATA%\HardwareStudioAI\bin`. It is not in the plugin.

**What it does.** It finds its own folder, reads which Studio version is installed there, compares that version's Node.js and connection scripts with the receipt the installer wrote, starts that version's own `node.exe` with that version's own connection script, and lets the two exchange messages over standard input and output. When the assistant closes the connection or stops it, the child processes stop too.

**What it does not do.** It does not download, does not use a shell, does not look for other programs on Path, does not read other applications' settings, and does not ask for administrator rights. Outside its installed place, or when a file does not match the receipt, it refuses to run, names the file and exits with code 3.

**Why there is a separate program.** An MCP server entry needs a command that exists. The server is JavaScript, and a new Windows computer has no Node.js. Asking for Node.js just to find the Node.js that Studio already carries would be circular. A script would need a shell. So the installer supplies one small program with a stable name.

**Why a bare name.** The plugin is the same file for everyone, and the folder contains the Windows account name. The plugin format expands variables only for the plugin's own folders. The user turns the Path entry on in the installer, it applies to that account only, and the uninstaller removes it.

**The risk that remains.** Windows searches Path in order, so a program with the same name in an earlier folder would run instead. Anyone who can write there can already run programs as that user. The long, specific name makes an accident unlikely. The installer looks at the user's Path when the plugin option is turned on and warns if another program with this name comes first; it does not touch that program.

**The alternative that was tried.** A small `server/start.mjs` inside the plugin, run by `node`, that opens the program from its fixed folder. It is not affected by Path, but it does not start on a computer without Node.js, and most of the intended users have none. Both forms pass `claude plugin validate --profile directory --strict`. Measurements: `docs/SO-SANH-PLUGIN.md`.

**What a reviewer may decide.** The pre-submission page recommends running a file in the plugin with plain arguments, and says that other commands can be held for a person to look at. This command is outside the plugin, so expect that. It is not a claim that the plugin will be rejected or accepted.

**How to verify it.** Source: `apps/connect/native` in the project repository, one dependency-free crate built from a pinned toolchain. The installer's `SHA256SUMS` lists the program's hash. Once a certificate exists, the program carries the publisher's Authenticode signature. Today it is **unsigned**. Before the connection script opens the servers, it compares every Studio file with the hashes recorded at build time and stops if one differs. These checks find damage and half-finished updates. They do not replace a signature: someone who can write to the folder can also write the receipt.
