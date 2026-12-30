# About the command in `.mcp.json`

```json
{ "mcpServers": { "hardware-ai-studio": { "command": "hardware-ai-studio-mcp", "args": ["--from", "claude"] } } }
```

**What it is.** A native Windows program of about 300 lines of Rust, `hardware-ai-studio-mcp.exe`, that the Hardware AI Studio installer puts in `%LOCALAPPDATA%\HardwareStudioAI\bin`. It is not in the plugin.

**What it does.** It finds its own folder, reads which Studio version is installed there, starts that version's own `node.exe` with that version's own connection script, and lets the two exchange messages over standard input and output. When the assistant closes the connection or stops it, the child processes stop too.

**What it does not do.** It does not download, does not use a shell, does not look for other programs on Path, does not read other applications' settings, and does not ask for administrator rights. Outside its installed place it refuses to run and exits with code 3.

**Why there is a separate program.** An MCP server entry needs a command that exists. The server is JavaScript, and a new Windows computer has no Node.js. Asking for Node.js just to find the Node.js that Studio already carries would be circular. A script would need a shell. So the installer supplies one small program with a stable name.

**Why a bare name.** The plugin is the same file for everyone, and the folder contains the Windows account name. The plugin format expands variables only for the plugin's own folders. The user turns the Path entry on in the installer, it applies to that account only, and the uninstaller removes it.

**The risk that remains.** Windows searches Path in order, so a program with the same name in an earlier folder would run instead. Anyone who can write there can already run programs as that user. The long, specific name makes an accident unlikely.

**How to verify it.** Source: `apps/connect/native` in the project repository, one dependency-free crate built from a pinned toolchain. The installer's `SHA256SUMS` lists the program's hash. Once a certificate exists, the program carries the publisher's Authenticode signature. Today it is **unsigned**. Before the connection script opens the servers, it compares every Studio file with the hashes recorded at build time and stops if one differs.
