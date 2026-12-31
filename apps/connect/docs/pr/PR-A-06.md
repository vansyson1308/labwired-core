## Description

**For review only. Do not merge into the base branch.** `feature/connect-04-directory-rc` is frozen at `f3dda0becd2541f7bd7792871393263e00452074` and serves as the point of comparison. The way to `main` is a separate plan: `apps/connect/docs/pr/VE-MAIN.md`.

This is CONNECT-05 and CONNECT-06 together. A person tells an AI assistant on their own computer what they want; Mạch Lab runs the firmware in simulation and CAD3D builds the case. 05 ends at `6725e750f4caa846a42c2e4af3f0586c5c579a77`, and 06 starts from there.

| Part | Where | What to look at first |
|---|---|---|
| Three-scene preview, Vietnamese and English, also as one offline HTML file | `apps/connect/site` | Every number comes from `site/mau/lightdock.json`, exported from a built package; missing data turns the action off |
| Writing after a cancel or a lost reply | `apps/connect/mcpb/index.mjs`, `apps/hardware-demo/web/studio.mjs` | Nothing is sent again; the user sees "not known whether it was saved" and is sent to the project list |
| One entry point for the owner's Windows 11 trial | `apps/connect/qa/Thu-Windows.cmd`, `qa/buoi-thu.mjs` | Checks the computer first, asks before saving a report, sends nothing |
| One candidate per system, checked before and after every suite | `apps/connect/cong/chay.mjs`, `phat-hanh/thanh-phan.mjs` | Results of different hashes, systems or builds cannot be added up |
| Independent reader of the results | `apps/connect/cong/doc.mjs`, `cong/ca.json` | Counts every case itself; refuses missing or repeated IDs, empty logs, wrong pins, other packages |
| Replacement of A01 to A10 | `apps/connect/docs/THAY-CONG-A01-A10.md` | Byte comparison stays at the native layer; only the layer sent to the assistant changes |
| Current directory rules and signing options, with links | `apps/connect/docs/YEU-CAU-HIEN-HANH.md` | |

## Pins

| | Commit |
|---|---|
| Mạch Lab source in the package | see `apps/connect/release.json` |
| CAD3D runtime | `434e8225242078968154bdcf076fdc466168b58c` |
| CAD side's test suites v4, v5, v6 (not a runtime) | `75a2e85ac0892d656531fff26a448d14e49c9039`, `3fe64f72aa12e648cfbb086ba5eb520147de12a3`, `c7ca61effade59cb96941616792a227fe9e5a97d` |
| CAD side's verdict on the three plugins and the extension: ACCEPTED, by content digest | `0241b867defa300247d1adac9185373c037c1804` |

## Results

RESULTS

## Not covered

- No signed-in assistant, no real Windows 11 PC. Windows results are from a Windows Server CI runner.
- The installer is unsigned. Nothing was submitted, listed or released. State: `RC_INTERNAL`; trial and public stay closed.
- The CAD side has not rerun the same bytes. The package is not attached anywhere public.

## Related Issues

None.

## Type of Change

- [x] Bug fix (non-breaking change which fixes an issue)
- [x] New feature (non-breaking change which adds functionality)
- [ ] Breaking change (fix or feature that would cause existing functionality to not work as expected)
- [ ] New peripheral/architecture support
- [x] Documentation update

## Checklist

- [ ] I have run `cargo fmt` and `cargo clippy`. Not applicable: no change under `crates/`.
- [x] I have added tests that prove my fix is effective or that my feature works.
- [x] I have updated the documentation accordingly.
- [x] My changes generate no new warnings.

## Screenshots (if applicable)

`apps/connect/site/anh/`
