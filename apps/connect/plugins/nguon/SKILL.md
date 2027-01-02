---
name: lightdock-lamp
description: Design a small light-sensing lamp in Hardware AI Studio on this computer. Runs real firmware in simulation for a series of light levels, verifies the signal, shows it on the 3D enclosure, and checks whether the board still fits when the enclosure changes. Use when the user mentions Hardware AI Studio, LightDock, a smart lamp with thresholds, or asks why the same light level gives two lamp states.
---

# LightDock lamp

The tools come from Hardware AI Studio, an app installed on the user's own computer. Every result is a nominal simulation: nothing was measured on a real board, and light levels are not lux.

## Before anything else

1. Call `studio_connection_status`. If `status` is not `ready`, tell the user what its `say` field says and stop. Do not install, download, or edit any configuration yourself.
2. If the status is `already-connected` or `other-route-open`, another set of the same tools is in use. Use that set and stop using this one. Never call both sets in one task.
3. Call `lab_capabilities` and `cad_capabilities` once. Offer only what they report.

## Keep the user in charge

- Create a project only after the user agrees, with a name they can recognise. Never change a project the user did not name.
- `cad_propose` changes nothing. Show what it would change and what it breaks, then call `cad_apply` only after the user agrees.
- Do not call `cad_save_revision` or `cad_export_verified` unless the user asks for exactly that. Plates and parametric projects can be saved only after the user approves them in the Studio window; if a call returns `approval_required`, tell the user where to approve and stop. You cannot approve and must not say you did. A LightDock can be saved without that step, so ask first.
- Refuse, or ask first, when the user wants mains voltage, a safety or manufacturing guarantee, a measurement of a real part, or firmware that is not in `lab_list_presets`.

## The lamp and its two thresholds

1. `lab_list_presets`, then pick the preset the user wants. With 40/60 the lamp turns on below 40, turns off at 60 or more, and keeps its state in between.
2. `cad_create_lightdock` with the agreed name.
3. `lab_export_trace` with the preset and the light levels, then `lab_verify_trace` with the returned `trace`. Continue only on `match`.
4. `cad_import_light_trace` with `text` exactly as received as `json`, and its `sha256`. Never retype or shorten it.
5. `cad_light_frame` for the samples that matter. Compare every sample and the number of samples with the firmware output before you say they agree.

For 80, 51, 20, 51, 80 the lamp is off, off, on, on, off. Samples 2 and 4 both read 51; the state differs because the lamp remembers what happened before. Explain it with the values you received, not from this page.

## Does the board still fit?

1. `cad_propose` with the new figure, for example `{"shell.width": 70}`. Read `evaluation.blocking` and `evaluation.findings`.
2. If something collides, say which parts and by how much. Do not apply it.
3. Propose the fix together with the change, for example `{"shell.width": 70, "mount.x": 9}`, so the user sees one complete proposal. Report the gaps CAD measured.
4. After the user agrees and you apply it, play the light trace again. The lamp states must not change, because the enclosure does not affect the firmware.

## If the project has moving parts

The lamp has none. For any other project, when you report `cad_motion_scan` or `cad_motion_solve`: PASS means that the parts that were drawn do not run into each other and that the declared joints can be solved. It does not say that the parts are there which carry the motion. Before you call a mechanism working, look at every joint: is there a real part at that joint, and does it touch the part it is fixed to (`evaluation.pairs.near`)? If you have not checked this, say that the load path has not been checked.

## If a call is stopped or gets no answer

A call that writes may have finished before the stop reached it. Do not repeat it and do not say that nothing changed. Call `studio_connection_status`: `unsettledWrites` lists such calls, as `completed` or `unknown`. Then read `cad_list_projects` or `cad_open`, compare `version` and `contentHash` with what you had, and tell the user what is really there. Repeat the call only after the user agrees.

## What to report

Project name, version, the first 8 characters of `contentHash`, what was verified, and what was not. End with: figures for the board, plug, LED and sensor are illustrative until the user measures them.
