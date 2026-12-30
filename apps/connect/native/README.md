# hardware-ai-studio-mcp

A very small program that the Hardware AI Studio installer puts in `%LOCALAPPDATA%\HardwareStudioAI\bin`. An assistant plugin names it as its MCP server command. It exists for one reason: the MCP adapter is a Node.js program, and a user's PC usually has no Node.js on `PATH`. Studio brings its own signed `node.exe`, but a plugin cannot know where that is.

What it does, all of it in [`src/main.rs`](src/main.rs):

1. Takes the folder it stands in as `<Studio>\bin`. It does not search the disk or read an address from the environment.
2. Reads one name from `ban.txt` in that folder. Only letters, digits, `.`, `_` and `-` are accepted.
3. Reads `bien-nhan.txt`, the receipt that the installer wrote: the same name on the first line, then the SHA-256 of `node.exe` and of every script of the adapter. It computes each of them again. If the receipt is missing, belongs to another version, does not list a file it is about to run, or if a file is missing or has changed, it stops with exit code 3 and says which file. This finds a half-finished update, a damaged disk and a file changed by another program. Someone who can write to this folder can also write the receipt, so this does not replace the signature of the installer.
4. Starts `<Studio>\cong-cu\<name>\node.exe` with `<Studio>\cong-cu\<name>\bo-cai\apps\connect\mcpb\index.mjs`, and hands over stdin, stdout and stderr. The adapter then compares every file of the installed app with the installer's receipt before it opens anything.
5. On Windows it puts itself in a job object, so its children end when it is ended.

What it does not do: download, update, listen on a port, use a shell, or run a program or script named by its caller. Its arguments are limited to `--from <claude|antigravity|openai>`, `--version`, and `--path status|add|remove`. The last one is used by the installer, only when the user chose it, to add or remove its own folder in the `Path` of the current user (`HKCU\Environment`).

It has no dependencies beyond the Rust standard library and `kernel32`, `advapi32` and `user32`. Exit code 2: wrong argument. Exit code 3: Studio is not installed or is incomplete; the reason is on stderr.
