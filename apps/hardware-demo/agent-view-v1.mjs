// SPDX-License-Identifier: MIT
// Hợp đồng hsa.agent-view.v1, dạng dữ liệu. Không có mã chạy ở đây: agent-view.mjs đọc bảng này, và bản JSON trong
// apps/connect/docs/agent-view/ là đúng nội dung này (có phép thử giữ hai bên khớp nhau).
//
// Con trỏ tính từ gốc câu trả lời của công cụ: structuredContent, và JSON nằm trong content[].text. `*` là mọi phần tử
// của một mảng, `**` cuối con trỏ là mọi chuỗi ở dưới. Dòng đứng trước thắng dòng đứng sau.
export const CONTRACT = {
  id: 'hsa.agent-view.v1',
  scope: 'Metadata that this machine generates by itself. Text that a person typed (project names, notes, sources, part names) is passed on unchanged, even if it looks like a path.',
  baseline: { cad3d: 'de5f00f595e10316ffdb23b2a177d6b7601e3614' },
  boundary: 'Applied by the process that the AI application starts, before the application receives a line. The CAD and Lab servers behind it keep their native protocol and answers.',
  labels: {
    '<workspace>': 'folder that keeps the projects of this account',
    '<exports>': 'folder that exported packages are written to',
    '<app>': 'folder of the installed application',
    '<path>': 'any other absolute path, in diagnostics only',
    '<not-local>': 'an address that should have been a page on this computer and is not',
  },
  transforms: {
    set: 'A string becomes `value`. null, a missing field and any other type stay as they are.',
    exportsFile: 'A string becomes `<exports>/` followed by its last path segment.',
    localUrl: 'http on 127.0.0.1, localhost or [::1] stays byte for byte. Any other string becomes <not-local>. Nothing is fetched.',
    keep: 'Unchanged.',
    knownFolders: 'Every occurrence of the three known folders becomes its label. An occurrence may be written with / or \\, with doubled backslashes, with \\\\?\\ in front, percent-encoded, as \\uXXXX, or in composed or decomposed Unicode; Windows folders are matched without regard to case. The longest folder wins. A folder only matches as a whole: <workspace>2 is another folder.',
    diagnostic: 'knownFolders first. Then every other absolute path (drive letter, UNC, or a system root listed in `roots`) becomes <path>, up to a quote, a line end, a colon or a sentence mark. A path that stands word for word in the arguments of the same call stays: the caller already has it.',
  },
  roots: ['home', 'Users', 'root', 'tmp', 'var', 'opt', 'usr', 'mnt', 'media', 'private', 'run', 'srv', 'etc', 'Volumes', 'Applications', 'Library'],
  fields: [
    { tool: 'cad_capabilities', pointer: '/workspace/folder', type: 'string', transform: 'set', value: '<workspace>', why: 'Usually contains the account name. workspace.id and workbench.run already tell stores and sessions apart.' },
    { tool: 'cad_capabilities', pointer: '/dataFolder', type: 'string', transform: 'set', value: '<workspace>', why: 'Same folder as workspace.folder.' },
    { tool: 'cad_capabilities', pointer: '/exportsFolder', type: 'string', transform: 'set', value: '<exports>', why: 'The person opens it with the button in Studio.' },
    { tool: 'cad_capabilities', pointer: '/workbench/app', type: 'string or null', transform: 'set', value: '<app>', why: 'The assistant does not start programs.' },
    { tool: 'cad_capabilities', pointer: '/workbench/startCommand', type: 'string', transform: 'set', value: 'open Hardware AI Studio on this computer', why: 'It was a command line with two paths. A label inside a command could be run, so the whole command goes.' },
    { tool: 'cad_export_verified', pointer: '/artifact/file', type: 'string', transform: 'exportsFile', why: 'The file name is enough to find the package.' },
    { tool: 'cad_motion_export', pointer: '/artifact/file', type: 'string', transform: 'exportsFile', why: 'As above.' },
    { tool: '*', pointer: '/error/workspace/folder', type: 'string', transform: 'set', value: '<workspace>', why: 'Errors are answers too.' },
    { tool: '*', pointer: '/error/startCommand', type: 'string', transform: 'set', value: 'open Hardware AI Studio on this computer', why: 'As in cad_capabilities.' },
    { tool: '*', pointer: '/error/recovery', when: { pointer: '/error/code', equals: 'shut' }, type: 'string', transform: 'set', value: 'The workbench could not be reached or opened, and nothing was changed. Ask the user to open Hardware AI Studio on this computer: its Connect page shows which folder it uses, and the folder stays on that screen. If another program holds the folder, they close Studio and every assistant that uses it, and open them again. Then they start this assistant anew.', why: 'The original asks the assistant to read out workspace.folder and to edit a command line.' },
    { tool: '*', pointer: '/error/recovery', when: { pointer: '/error/code', equals: 'notFound' }, type: 'string', transform: 'set', value: 'Call cad_list_projects or cad_open and use an id from there. If the user sees it in the app and it is not listed, this server works in another store than the app. Compare `workspace.id` and `workbench.run` of cad_capabilities with the store code (mã kho) and the code of the run (mã phiên) on the Connect page of Hardware AI Studio while both are open; the same `workspace.id` alone does not prove that it is one store. Where they differ, tell the user, who connects this assistant again on that page, and change nothing until they are the same. No folder has to be copied into this conversation. Do not make the project a second time.', why: 'The original asks the assistant to compare workspace.folder, which is now a label, and to edit a command line.' },
    { tool: '*', pointer: '/error/code', type: 'string', transform: 'keep', why: 'Machine code of the error.' },
    { tool: '*', pointer: '/**/page', type: 'string', transform: 'localUrl', why: 'The person needs it to look and to approve. It opens on this computer only.' },
    { tool: '*', pointer: '/workbench/url', type: 'string or null', transform: 'localUrl', why: 'As above.' },
    { tool: '*', pointer: '/workbench/lightdockUrl', type: 'string or null', transform: 'localUrl', why: 'As above.' },
    { tool: '*', pointer: '/workbench/digitUrl', type: 'string or null', transform: 'localUrl', why: 'As above.' },
    { tool: '*', pointer: '/workbench/modelUrl', type: 'string or null', transform: 'localUrl', why: 'As above.' },
    { tool: '*', pointer: '/projects/*/problem', type: 'string', transform: 'diagnostic', why: 'Why a project file could not be read.' },
    { tool: '*', pointer: '/error/**', type: 'string', transform: 'diagnostic', why: 'Words of an error name files and folders.' },
  ],
  userText: [
    ...['/name', '/label', '/projects/*/name', '/revision/name', '/revision/note', '/revisions/*/name', '/revisions/*/note', '/recentChanges/*/what', '/error/last/what', '/trace/label', '/traces/*/label'].map((pointer) => ({ tool: '*', pointer, why: 'A name or a note that a person or an assistant gave, or the line of history made from it.' })),
    ...['/draft/**', '/figures/**', '/startingValues/**', '/valueOrigins/**', '/evaluation/**', '/changedFigures/**'].map((pointer) => ({ tool: '*', pointer, why: 'The design itself: titles, sources and words of evidence that came with it, and what the kernel computed from it.' })),
  ],
  otherStrings: { transform: 'knownFolders', why: 'No other field held a path in the measured answers of the pinned build. A field that a later build adds is still covered for the three known folders.' },
  channels: {
    'result.structuredContent': 'the table above',
    'result.content[].text, a JSON object or array': 'parsed, the table above, then written back with only the changed strings replaced',
    'result.content[].text, anything else': 'diagnostic when isError is true, otherwise knownFolders',
    'result.content[] of type image or audio': 'never touched',
    'result._meta and every other string of a result': 'knownFolders',
    'error.message and error.data of JSON-RPC': 'diagnostic',
    'notifications to the application': 'diagnostic on every string of params',
    'initialize and tools/list': 'knownFolders',
    'studio_connection_status': 'diagnostic on /say, everything else is built without paths',
    stderr: 'diagnostic, because AI applications keep it in their logs',
    'requests from the application': 'passed on unchanged',
  },
  invariants: ['No field is added, removed, renamed or given another type.', 'Every byte outside the replaced strings is kept: number spelling, key order, spacing.', 'workspace.id, workbench.run, project, version, contentHash, sha256, bytes, approval state, limits, measurements, images and firmware data are never changed.', 'No label is accepted as an argument: no tool takes a folder or a file.'],
};
