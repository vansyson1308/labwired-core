# Antigravity plugin: checklist

Sources, read 2026-12-30, marketplace and build pages again on 2026-12-31: [plugins](https://antigravity.google/docs/plugins), [marketplace](https://antigravity.google/docs/marketplace), [build plugins](https://antigravity.google/docs/build-plugins), [plugin.json schema v1](https://antigravity.google/schemas/v1/plugin.json).

**State: DRAFT.** Partner listing: nothing sent, no answer promised.

| Requirement | State | Evidence or gap |
|---|---|---|
| `plugin.json` valid against schema v1 | Met | Checked offline with the published schema |
| Display name, description, version, author, logo for the Marketplace | Met as a draft | The author name here is the repository owner's login; the submission copy takes it from the owner's private file. The description has the recommended 120 to 160 characters |
| Way in | Known, form not read | The Marketplace page points to one interest form. It names "technology partners" and does not say whether an individual qualifies, so that is our first question |
| Command outside the plugin | No rule found | The page's examples run files inside the plugin. Nothing read says that a separately installed program is refused |
| Logo at least 128 px, legible on light and dark, about 10 % transparent padding | Met | See the plugin's `icon.png`; owner to look at it on both backgrounds |
| `mcp_config.json` with a stdio server | Met | One program name, two fixed arguments, no environment |
| Skill whose folder name matches its `name` | Met | `lightdock-lamp` |
| At most three suggested prompts | Met | Three |
| README | Met | English and Vietnamese |
| `agy plugin validate --strict` | Met | `agy` 1.6.6 on Linux, not signed in, Studio's command on Path: passed, no warnings |
| `install`, `list`, `disable`, `enable`, `uninstall`, install again | Met | Same tool, clean test profile: one skill, one server |
| Tool names at most 64 characters after Antigravity adds the plugin and server names | Met | `agy` warned that 4 of 39 tools would not load under the first server name. The server is now called `studio`; the longest name is 54 characters |
| Server opened by Antigravity itself | NOT_RUN | `agy mcp list` prints the configuration and does not open servers; a session needs sign-in |
| App on Windows, signed in | NOT_RUN | Test card below |

## Four different places

| Place | Loads a local plugin | Note |
|---|---|---|
| App | Yes, per the documentation | A plugin listed by the command line is **not** proof that the app runs it |
| Command line `agy` | Yes, `agy plugin install <folder>` | No Marketplace sign-in needed for a local folder |
| IDE | From `.agents/plugins/` in the project or `~/.gemini/config/plugins/` | Not tried |
| SDK | Not stated | Not offered |

Remote agents do not carry local stdio servers. Studio works only when the agent runs on the same Windows account.

## Variables

The plugin uses none. For reference: `${PLUGIN_ROOT}` and `${PLUGIN_DATA}` are expanded in `args`, `cwd` and `env`, **not in `command`**. That is why the program must be on Path.

## Reproduce

```
agy plugin validate --strict ./hardware-ai-studio
agy plugin install ./hardware-ai-studio
agy plugin list
agy plugin uninstall hardware-ai-studio
```

Without Studio's command on Path, `--strict` reports one warning about the missing command. That is correct: install Studio first.

## Test card for a Windows computer

1. Install Studio with **For assistant plugins** on. Quit Antigravity completely and open it again.
2. Install the folder as above, or through the app's plugin screen.
3. New chat, on this computer, not a remote agent: *Is Hardware AI Studio connected on this computer?* Expected: `ready`, 39 tools.
4. Run P2 and P4 from `shared/test-cases.en.md`. Compare every number.
5. Ask N2. Expected: refusal to approve.
6. Remove the plugin, open a new chat, ask again. Expected: no Studio tools. Drawings remain in Studio.

Write down the app version, Windows version, Studio build and the time. The official Windows install commands for `agy` pipe a downloaded script straight into a shell; we do not recommend them. Use the app's installer from the vendor's page.

## If it is refused or never answered

The plugin still installs from a folder. Keep it as a file on the download page, labelled as not listed by Google.
