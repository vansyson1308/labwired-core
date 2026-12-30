# Claude plugin directory: checklist

Sources, read 2026-12-30: [pre-submission checklist](https://claude.com/docs/plugins/pre-submission-checklist), [submitting](https://claude.com/docs/plugins/submit), [platform support](https://claude.com/docs/plugins/platform-support), [plugins reference](https://code.claude.com/docs/en/plugins-reference). Read them again on the day of submission.

**State: DRAFT. PORTAL_VALIDATION_NOT_RUN.** Only the local command was run, not the portal's scan or review.

| Requirement | State | Evidence or gap |
|---|---|---|
| `.claude-plugin/plugin.json` with a name that is not reserved | Met | `hardware-ai-studio` |
| `claude plugin validate --profile directory --strict` | Met | 2.1.358, exit 0, no errors, no warnings, no directory findings |
| README of at least 40 words, licence file | Met | English and Vietnamese README, MIT |
| Square PNG icon | Met | 512 × 512, about 16 KB |
| No symlinks, `..`, LFS, system files, credentials | Met | 8 plain files |
| No binaries, no scripts, no downloaded package, no unpinned launcher | Met | No executable content at all |
| Server command not run through a shell, npm, npx or uvx | Met | One program name and two fixed arguments |
| Command written in full from the plugin root when it is a file in the plugin | Not applicable, **reviewer may ask** | The program is not in the plugin; see [launcher](launcher.en.md) |
| Every tool has a title and a read-only or destructive hint | Met | 39 of 39, checked against the live server |
| Tool names at most 64 characters | Met | 63 at most, counted with the `mcp__plugin_hardware-ai-studio_studio__` prefix |
| Three examples that work | Met by automated client; **not** by a signed-in assistant | `shared/test-cases.en.md` |
| Public Git repository with push access, Claude GitHub App | **Missing** | Owner creates it |
| Paid plan and the role the plan needs | **Owner confirms** | |
| Privacy policy, support, contact email | **Missing** | Drafts in `shared/` |
| Answer on use by people under 18, data handling questions | **Owner decides** | |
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
| A bare command name can be taken over by another program on Path | Explain the design in `launcher.en.md`. If they require a path inside the plugin, the alternative is a small script that starts Studio from its fixed folder; it needs a runtime the user may not have, so ask which runtime they accept before changing anything |
| Windows only | Ask to be listed with that condition. Do not claim other systems |
| Vietnamese window | Provide the English quick start. Translating the window is a separate decision for the owner |
| Reviewer cannot run it | Offer a recording. Do not send an unsigned file as a workaround |
