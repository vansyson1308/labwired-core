# Claude plugin directory: checklist

Sources: [pre-submission checklist](https://claude.com/docs/plugins/pre-submission-checklist), [submitting](https://claude.com/docs/plugins/submit), [who can submit](https://claude.com/docs/directory/publish) and the [directory policy](https://support.claude.com/en/articles/13145358-anthropic-software-directory-policy), read 2026-12-31; [platform support](https://claude.com/docs/plugins/platform-support) and [plugins reference](https://code.claude.com/docs/en/plugins-reference), read 2026-12-30. Read them again on the day of submission.

**State: DRAFT. PORTAL_VALIDATION_NOT_RUN.** Only the local command was run, not the portal's scan or review.

| Requirement | State | Evidence or gap |
|---|---|---|
| `.claude-plugin/plugin.json` with a name that is not reserved | Met | `hardware-ai-studio` |
| `claude plugin validate --profile directory --strict` | Met | 2.1.358, exit 0, no errors, no warnings, no directory findings |
| README of at least 40 words, licence file | Met | English and Vietnamese README, MIT |
| Icon | Met, **not asked for** | 512 × 512 PNG, about 16 KB. Neither page names an icon |
| At most 512 files in the plugin folder, each under 256 KiB unless it is an image or a font | Met | 7 files. The eighth file, `claude/.claude-plugin/marketplace.json`, sits outside the plugin folder and is only a catalogue for local tests |
| Repository under 50 MiB as an archive and under 10,000 files | **Not met by the development repository** | 122.8 MB and 23,153 files. The owner needs a small public repository that holds only the plugin |
| No symlinks, `..`, LFS, system files, credentials | Met | 7 plain files |
| No binaries, no scripts, no downloaded package, no unpinned launcher | Met | No executable content at all |
| Server command not run through a shell, npm, npx or uvx | Met | One program name and two fixed arguments |
| Command paths written in full from `${CLAUDE_PLUGIN_ROOT}` | **Open question** | Our command is a program on Path, not a path. Neither the checklist nor the policy says whether a separately installed program is allowed, and the local validator does not object. A reviewer may hold it; see [launcher](launcher.en.md) |
| Every tool has a title and a read-only or destructive hint (policy 5.E) | Met | 39 of 39, checked against the live server |
| Tool names at most 64 characters (policy 5.C) | Met | 63 at most, counted with the `mcp__plugin_hardware-ai-studio_studio__` prefix |
| Three examples that work (policy 3.E) | Met by automated client; **not** by a signed-in assistant | `shared/test-cases.en.md` |
| Git repository with push access | **Missing** | Owner creates it. The Claude GitHub App is needed only for a private repository |
| Paid plan | **Owner confirms** | Pro, Max and Ultra submit from the owner's own account, with no role to check. A free account cannot submit |
| Contact email in the form; support channel and contact for product and security concerns (policy 3.B) | **Owner's private file** | The values are kept outside this repository. The support page is built from them by `ho-tro/dung.mjs` and needs an HTTPS address |
| Privacy policy | **Missing** | The policy asks for a link when software collects user data or connects to a remote service. This one does neither, but the drafts in `shared/` should be published anyway |
| Four data handling questions, one of them on use by people under 18 | **Answered in the owner's private file** | The owner checks the wording in the form |
| Four acknowledgements in the form | **Owner only** | |
| Reviewer can get Studio | **Missing** | Needs a signed installer at a fixed HTTPS address. A CI artifact is not a reviewer download |

## Where it loads

Claude Code in the terminal, IDE and the Code tab: yes. Cowork: only when its session runs on this computer; the documentation does not say how a Windows program is reached there, so this is NOT_RUN. Chat tab: local servers in plugins are ignored; use the `.mcpb` file. That file is installed by hand and is **not** submitted: the directory no longer takes MCPB.

## Check commands

```
claude plugin validate --profile directory --strict ./hardware-ai-studio
claude plugin marketplace add ./claude
claude plugin install hardware-ai-studio@hardware-ai-studio-local
claude mcp list
```

Expected in the last line: `plugin:hardware-ai-studio:studio: hardware-ai-studio-mcp --from claude - ✔ Connected`.

## If it is held or refused

| Reason given | Answer |
|---|---|
| The plugin depends on a separate app | True, and stated in the first lines of the README. Offer the signed installer, its hash and the uncut recording |
| A bare command name can be taken over by another program on Path | Explain the design in `launcher.en.md`. If they require a path inside the plugin, a tested alternative exists (`trials()` in `plugins/dung.mjs`): a small file run by `node`. It needs Node.js on the user's computer, so ask first whether the host supplies one |
| Windows only | Ask to be listed with that condition. Do not claim other systems |
| Vietnamese window | Provide the English quick start. Translating the window is a separate decision for the owner |
| Reviewer cannot run it | Offer a recording. Do not send an unsigned file as a workaround |
