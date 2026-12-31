# Tools and permissions

Generated from `tools/list` as the plugin returns it. 39 tools: 27 only read, 12 can write. None is marked destructive, none reaches the internet (`openWorldHint` is false for all), and none deletes a project.

"Writes" always means Studio's own store under `%LOCALAPPDATA%\HardwareStudioAI`, or the export folder the user set in Studio. No tool takes a file path, runs a command the user or assistant types, or opens another program.

| Tool | Title | Effect | First line of its description |
|---|---|---|---|
| `cad_apply` | Apply a proposal | Adds or changes, in Studio's own folder | Make the change a proposal says in the project's draft, exactly that one, if the project is still at the version it was made from. |
| `cad_capabilities` | What this server can do | Reads only | What this server can do here. |
| `cad_compare` | Compare revisions | Reads only | Compare two saved revisions, a revision with the draft, or a revision with a proposal that is not applied yet. |
| `cad_create_digit` | Create a MORPH ONE digit | Adds or changes, in Studio's own folder | Start a MORPH ONE digit. |
| `cad_create_lightdock` | Create a LightDock project | Adds or changes, in Studio's own folder | Start a LightDock project. |
| `cad_create_model` | Create a project of declared parts | Adds or changes, in Studio's own folder | Start a project of parts designed freely. |
| `cad_create_plate` | Create a plate project | Adds or changes, in Studio's own folder | Start a project for an adapter plate. |
| `cad_digit_frame` | Show a sample of a segment trace | Reads only | Play one sample of a segment trace on a digit. |
| `cad_evaluate` | Evaluate a design | Reads only | Review a draft, a saved revision or a proposal against the distances entered. |
| `cad_export_verified` | Export a verified review package | Adds or changes, in Studio's own folder | Pack a saved revision that meets its rules, and for a plate or a parametric project was approved by a person, as a ZIP to review. |
| `cad_import_light_trace` | Import a light trace | Adds or changes, in Studio's own folder | Keep a light trace. |
| `cad_import_segment_trace` | Import a segment trace | Adds or changes, in Studio's own folder | Keep a segment trace. |
| `cad_light_frame` | Show a sample of a light trace | Reads only | Play one sample of a light trace on a LightDock. |
| `cad_list_projects` | List projects | Reads only | List the projects on this machine, plates, LightDocks, MORPH ONE digits and parametric projects, newest first, with their versions. |
| `cad_motion_export` | Export a motion | Adds or changes, in Studio's own folder | Write the motion of an approved revision down as files, into the export folder. |
| `cad_motion_scan` | Scan a motion for collisions | Reads only | Find out whether parts of a parametric project run into each other anywhere on the driver's way, not only at angles that were looked at. |
| `cad_motion_solve` | Solve the motion of a mechanism | Reads only | Work out where the parts of a parametric project stand when its driving shaft is at given angles, from the joints its `motion` block declares and from nothing else. |
| `cad_open` | Open a project | Reads only | Open a project. |
| `cad_path_check` | Check a mechanism against its path | Reads only | Find out where a mechanism really takes its tool and hold that to its target. |
| `cad_path_synthesize` | Make a mechanism for a path | Adds or changes, in Studio's own folder | Give the way a tool is to go and get back a mechanism that takes it along. |
| `cad_preview` | Preview a design | Reads only | See the design. |
| `cad_propose` | Propose a change | Reads only | Work out a change to a project's draft without making it. |
| `cad_save_revision` | Save an immutable revision | Adds or changes, in Studio's own folder | Freeze the draft of a project as the project's next revision, which nothing can change afterwards. |
| `cad_search` | Search permitted alternatives | Reads only | For plates only. |
| `cad_undo` | Undo or redo | Adds or changes, in Studio's own folder | Take back the last step of a project's draft, or with redo go forward again. |
| `lab_run_axis` | Run the simulated axis | Reads only | Run the simulated stepper axis. |
| `lab_read_axis_run` | Read an axis run | Reads only | Read part of an existing run, at most 400 rows a call. |
| `lab_report_axis_run` | Report on an axis run | Reads only | Report, layer by layer, on one run of one mechanism. |
| `lab_verify_axis_run` | Verify an axis run again | Reads only | Run again from the start with the same configuration and compare the SHA-256 of the trace with the recorded one. |
| `lab_capabilities` | What the Lab supports | Reads only | The board, firmware, limits and contract versions this server supports. |
| `lab_list_presets` | List the ready-made thresholds | Reads only | The threshold pairs that have precompiled firmware for the lamp lesson. |
| `lab_run_light` | Run the lamp firmware | Reads only | Run the firmware on a series of light levels and return the ADC value and the level of pin PB5 read from the engine at each sample. |
| `lab_compare_light` | Compare two threshold pairs | Reads only | Run the same series on two configurations and point out the samples at which the lamp differs. |
| `lab_export_trace` | Export a light trace for CAD | Reads only | Run the firmware and pack the result as an hsa.light-trace v1 signal for CAD. |
| `lab_verify_trace` | Verify a light trace again | Reads only | Run the firmware again for an hsa.light-trace v1 signal and compare every sample. |
| `lab_run_digit` | Run the digit firmware | Reads only | Experimental. |
| `lab_export_segment_trace` | Export a digit trace for CAD | Reads only | Experimental. |
| `lab_verify_segment_trace` | Verify a digit trace again | Reads only | Experimental. |
| `studio_connection_status` | Hardware AI Studio connection status | Reads only | Says which installed Hardware AI Studio build this plugin reached, whether its two local servers opened, and what to do if they did not. |
