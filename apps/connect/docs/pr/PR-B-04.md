# Nháp PR B: phần CAD của CONNECT-01 tới 04

Soạn từ diff thật của kho công khai `vansyson1308/cad3d`, để hai bên dùng cùng khuôn. Agent CAD sở hữu nhánh này; bản của agent CAD, nếu khác, thì theo bản đó.

**Title:** `Review only: run identity and connection reviews for AI assistants (CONNECT-01..04)`

**Base:** `claude/round11-personal` · **Head:** `feature/connect-04-cad-review` · **Draft**

---

## Scope

**For review only. Do not merge into the base branch: it is frozen and serves as the point of comparison.**

35 commits, 138 files, +20,045 −56. Two kinds of change, to be read separately:

| Kind | Commits | Read as |
|---|---|---|
| **Runtime**: which run of the workbench a client works through | `de5f00f595e10316ffdb23b2a177d6b7601e3614` is the last commit that Studio ships | Product code |
| **Tests and contracts**: `apps/cad3d-mcp/connect`, `review`, `review4` | everything after `de5f00f5`, up to `75a2e85ac0892d656531fff26a448d14e49c9039` | Independent checks of the Mạch Lab package. Never pinned as a runtime |

## Results

Measured with `review4` at `75a2e85a…`, on packages built by the Mạch Lab side. The fixed table has 408 required cases over 8 columns: 63, 61, 62, 50, 46, 46, 4 and 76. Case X08 was also marked required for the three plugins on Windows CI and passed there; it is counted apart. Details: `docs/KET-QUA-05.md` of the Mạch Lab repository.

## Known problems

- In `de5f00f5`, a write that is cancelled very early can still finish and leave a draft. Fixed on the CAD side for CONNECT-05 in a commit of its own, `434e8225242078968154bdcf076fdc466168b58c`, which is not part of this pull request.
- N8: `HISTORICAL / NOT_RETESTED`. Clearance and freedom to move do not show by themselves that parts are connected well enough to transmit force.

## Review checklist

- [ ] Read `de5f00f5` as product code on its own: run identity, old clients, no new way to reach the store
- [ ] The review code does not import the filter that it judges
- [ ] `profiles.json` decides which cases must pass; the runner does not
- [ ] No answer key, personal path or drawing of a person in the fixtures
- [ ] Workflows: `contents: read`, pinned actions, no secrets

## Risks and going back

A runtime without a run identity still works: Studio then says that the run cannot be compared. Going back means pinning `80f0cbc4…`; projects keep their format.
