# Nháp PR A: CONNECT-01 tới 04

**Title:** `Review only: connect Hardware AI Studio to AI assistants (CONNECT-01..04)`

**Base:** `claude/hardware-studio-r11` · **Head:** `feature/connect-04-directory-rc` · **Draft**

---

## Description

**For review only. Do not merge into the base branch: it is frozen and serves as the point of comparison.**

67 commits, 204 files, +13,529 −158. This adds a way for an AI assistant on the same Windows computer to use Mạch Lab and CAD3D through one local MCP connection, and an installer for one Windows account.

| Part | Where | What to look at first |
|---|---|---|
| Connection script, one server for both engines | `apps/connect/mcpb/index.mjs`, `apps/hardware-demo/relay.mjs` | Which tools pass, how a second connection steps aside, what happens when a server stops |
| `hsa.agent-view.v1`, replaces folder paths before a result reaches the assistant | `apps/hardware-demo/agent-view*`, `apps/connect/docs/agent-view` | The rule table is owned by the CAD side; its digest is checked here |
| Native command that plugins start | `apps/connect/native` | Receipt check, no shell, no download |
| Installer and rollback | `apps/connect/installer`, `apps/connect/exe` | One account, no administrator rights, Path restored character for character |
| Three plugin folders from one source | `apps/connect/plugins` | No executable content |
| Studio's connection screen | `apps/hardware-demo/web/connect*`, `personal/*` | Shows the change to a settings file before writing, keeps a backup |
| Tests and Windows CI | `apps/connect/test`, `.github/workflows/connect-0{1,2,3,4}.yml` | |
| Submission drafts | `apps/connect/submissions` | Drafts only; nothing was sent |

## Results

Runtime pins: Mạch Lab `f76a1389758ae2e17c192ec6f69406940008bb30`, CAD3D `de5f00f595e10316ffdb23b2a177d6b7601e3614`. `75a2e85a…` is the CAD side's test suite, not a runtime.

- Windows CI [run 52801909067](https://github.com/vansyson1308/labwired-core/actions/runs/52801909067): success. The run built several packages, so its results belong to different files; see `docs/KET-QUA-05.md` for the split.
- Not covered: a signed-in assistant, a real Windows 11 PC, a signed installer. State: `RC_INTERNAL`.

## Known problems

- A tool call cancelled in its first milliseconds can leave a draft in CAD3D `de5f00f5` although the call reports "cancelled". CONNECT-05 stops the connection script from saying that nothing changed; the fix in the CAD server is CAD3D `434e8225242078968154bdcf076fdc466168b58c`, pinned from CONNECT-05 on and not yet on GitHub.
- Direct entries written before CONNECT-04 still work and still show folder paths until the user connects again.
- Files are unsigned.

## Related Issues

None. Review of the CAD side: draft PR B in `vansyson1308/cad3d`.

## Type of Change

- [ ] Bug fix (non-breaking change which fixes an issue)
- [x] New feature (non-breaking change which adds functionality)
- [ ] Breaking change (fix or feature that would cause existing functionality to not work as expected)
- [ ] New peripheral/architecture support
- [x] Documentation update

## Review checklist

- [ ] Only one connection offers tools at a time; a second one shows its status and nothing else
- [ ] No tool takes a file path or a command; no server listens beyond `127.0.0.1`
- [ ] The paths that `agent-view` replaces are the ones Studio generates; text typed by the user passes unchanged
- [ ] Writing another app's settings: shown first, consent, backup, only our entries removed on disconnect
- [ ] Uninstall and rollback keep the drawings
- [ ] Workflows: `contents: read`, actions pinned by commit, no secrets, no `pull_request_target`
- [ ] No personal data and no signed or unsigned Windows program in the branch

## Risks and going back

The branch only adds folders under `apps/` and 4 workflows, and changes Studio's own app. Nothing in `crates/` changes between base and head. To go back, use the R11 package; the installer keeps the previous version and option 6 returns to it. Projects are not converted.

## Checklist

- [x] I have run `cargo fmt` and `cargo clippy`. (No Rust in the workspace changed here; `apps/connect/native` is its own crate.)
- [x] I have added tests that prove my fix is effective or that my feature works.
- [x] I have updated the documentation accordingly.
- [x] My changes generate no new warnings.

## Screenshots (if applicable)

`apps/connect/submissions/shared/images`, taken from an automated run on Linux.
