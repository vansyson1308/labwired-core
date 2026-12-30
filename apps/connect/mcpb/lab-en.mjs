// SPDX-License-Identifier: MIT
// Tên và mô tả tiếng Anh của công cụ Mạch Lab, chỉ dùng ở đường plugin. Bản tiếng Việt trong máy chủ là bản gốc;
// phép thử lab-en.test.mjs đòi đủ đúng mọi công cụ và đúng các con số giới hạn. Không thêm khả năng nào ở đây.
export const LAB_INSTRUCTIONS = `Runs real ATmega328P firmware in the LabWired engine. Every result is a simulation and has not been compared with a real board or motor.

Lamp lesson: lab_run_light and its group. "Time" there is the sample number, not seconds. A trace made by lab_export_trace can be handed to cad_import_light_trace unchanged, together with its sha256.

Stepper axis: one run takes three calls. lab_run_axis returns a run code and angles.grid; cad_path_check takes that grid and returns atGrid, proof and scope; lab_report_axis_run takes atGrid (as grid), the target path, proof and scope, and separates the error of each layer. The Lab does not work out tool positions itself.

A pass is about one axis and one tool only. "outside" in the report lists motion that was NOT judged.`;

export const LAB_EN = {
  lab_run_axis: { title: 'Run the simulated axis', description: 'Run the simulated stepper axis: real firmware emits STEP/DIR, the mechanism model follows each pulse edge, and the home switch reads the angle of that model. Returns a summary, a run code and a grid of angles to ask CAD about once. The same configuration always gives the same trace. Call and wait; it usually takes seconds and stops with a timeout after 55 seconds. A programme may not exceed 8 simulated seconds including homing; longer ones are refused before they run. Homing turns the shaft from an unknown place, so the tool may pass where it is lowered to the work surface. Nothing here proves clearance during homing: on a real machine, remove the workpiece or lift the tool first.' },
  lab_read_axis_run: { title: 'Read an axis run', description: 'Read part of an existing run, at most 400 rows a call. what: steps gives one row per pulse; events gives pin edges; angles gives the angles that need a pose, which are rarely needed because lab_run_axis already returns them as a grid.' },
  lab_report_axis_run: { title: 'Report on an axis run', description: 'Report, layer by layer, on one run of one mechanism. CAD solves the tool poses: give angles.grid of lab_run_axis to cad_path_check, then copy its atGrid unchanged into grid here, the whole turn in one call. Poses are remembered per mechanism. A missing angle is reported as missing, never interpolated. A grid of 3200 angles is about 90 KB. Judging against time needs exactly one turn from 0° and at least three cycles. onPath says whether the tool followed the path, onTime whether the programme finished in time; a pass needs both. Travel moves must stay at least 2 mm above the drawing surface.' },
  lab_verify_axis_run: { title: 'Verify an axis run again', description: 'Run again from the start with the same configuration and compare the SHA-256 of the trace with the recorded one. One different byte is a mismatch.' },
  lab_capabilities: { title: 'What the Lab supports', description: 'The board, firmware, limits and contract versions this server supports.' },
  lab_list_presets: { title: 'List the ready-made thresholds', description: 'The threshold pairs that have precompiled firmware for the lamp lesson: on when the level is below onBelow, off when it is offAtOrAbove or higher, unchanged in between.' },
  lab_run_light: { title: 'Run the lamp firmware', description: 'Run the firmware on a series of light levels and return the ADC value and the level of pin PB5 read from the engine at each sample. Every call starts a new machine with the lamp off.' },
  lab_compare_light: { title: 'Compare two threshold pairs', description: 'Run the same series on two configurations and point out the samples at which the lamp differs.' },
  lab_export_trace: { title: 'Export a light trace for CAD', description: 'Run the firmware and pack the result as an hsa.light-trace v1 signal for CAD. The sha256 is that of "text" written unchanged as UTF-8.' },
  lab_verify_trace: { title: 'Verify a light trace again', description: 'Run the firmware again for an hsa.light-trace v1 signal and compare every sample. A sample file (source: fixture) is always refused.' },
  lab_run_digit: { title: 'Run the digit firmware', description: 'Experimental: run the firmware of one seven-segment digit and return the levels of the seven pins read from the engine after the firmware confirmed each sample. Bit 0 is segment a, bit 6 is g. Every call starts a new machine with all segments off.' },
  lab_export_segment_trace: { title: 'Export a digit trace for CAD', description: 'Experimental: run the digit firmware and pack the result as an hsa.segment-trace v1 signal for CAD. The sha256 is that of "text" written unchanged as UTF-8.' },
  lab_verify_segment_trace: { title: 'Verify a digit trace again', description: 'Experimental: run the digit firmware again for an hsa.segment-trace v1 signal and compare every sample. A sample file (source: fixture) is always refused.' },
};
