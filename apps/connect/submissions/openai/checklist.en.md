# ChatGPT and Codex: checklist

Sources: [desktop-only plugins](https://developers.openai.com/plugins/deploy/desktop-only), [submission](https://developers.openai.com/plugins/deploy/submission) and [plugin guidelines](https://developers.openai.com/plugins/plugin-guidelines), read 2026-12-31; [build plugins](https://developers.openai.com/plugins/build/plugins), read 2026-12-30.

**State: ELIGIBILITY_BLOCKED.** "Local MCP submissions are limited to approved partners." A Plus or Pro subscription does not make anyone a partner. Until OpenAI answers, nothing here can be submitted.

| Requirement | State |
|---|---|
| Organization approved and on the allowlist | **Blocked.** Owner sends `eligibility-request.en.md` |
| Identity verification, individual or business | **Owner**, in the organization settings |
| Suitable for general audiences, including users aged 13 to 17 (guideline 3.2) | **Open question.** This edition is offered to adults only. Its content is not mature, but the two statements may not fit together. Ask before applying; do not change the audience only to pass |
| Support contact and published privacy policy (guidelines 2.2, 4.1) | **Missing**, needs an HTTPS address |
| Server **and its dependencies** in the package | **Not met by design**, see below |
| One MCP server per plugin | Met |
| No hooks | Met |
| Every tool states `readOnlyHint`, `destructiveHint` and `openWorldHint` as true or false (guideline 6.3) | **Partly.** 25 of 39 state all three. 14 read-only tools leave out `destructiveHint`: 13 in the CAD server and the status tool. To add before any submission; the CAD side owns 13 of them |
| Exactly five positive and three negative cases | Ready, `shared/test-cases.json` |
| Recording, website, support, privacy and terms at HTTPS addresses | **Missing**, owner |
| Display name and short description at most 30 characters | Met |
| Square logo, at most 5 MiB | Met |

## What works today without a listing

Codex on Windows can use Studio's own connection: in Studio, **Connect**, Codex. Studio adds two entries to the user's `config.toml` after a preview and a backup, with or without the `codex` command. That route is separate from the plugin and has its own column in the compatibility table.

## Internal compatibility check

The folder made by `plugins/dung.mjs` for `openai` was installed with `codex` 0.180.0 from a local marketplace, not signed in. The Codex app server started the program and listed 39 tools; removing the plugin removed the server. This shows that the format and the start command fit. It is not a submission package and not a signed-in session.

## The bundle rule

| Option | Size | Effect |
|---|---|---|
| A. Plugin depends on installed Studio (today) | under 100 KB | Contradicts the sentence "include the server and its dependencies" unless OpenAI agrees |
| B. Whole Studio in the plugin | about 75 to 100 MB compressed, over 200 MB unpacked, more than 1,600 files, three `.exe` | A second copy of Studio beside the installed one, with updates outside our installer. The store can be shared, but two versions could open it |
| C. Only the simulator in the plugin | smaller, not measured | Loses the 3D and CAD half, which is the point of the product |
| D. Skills-only plugin | tiny | Not honest: it would list a product that cannot run. MCP cannot be added to it later. **Rejected** |

Recommendation: ask question 2 of the request first. If the answer is "everything in the package", build option B as a separate project after signing exists.

## Deep links

`codex://new?prompt=…` only fills in the message; the user reads it and sends it. The links are generated and compared character by character in the automated page test. Whether Codex on Windows opens them is NOT_RUN. The page always offers a copy button beside the link, and says that it cannot see whether the app opened.

## If refused

Stay with the local connection, which needs no listing. Do not publish through a third-party marketplace under a name that suggests approval.
