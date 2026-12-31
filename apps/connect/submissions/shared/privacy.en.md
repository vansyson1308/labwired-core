# Privacy notice, draft for the owner's approval

**DRAFT, not in force.** Written from the code. The owner must approve the text, add the name and contact of the responsible person, and decide the audience and governing law before it is published at an HTTPS address.

*Responsible party:* [owner decides] · *Contact:* [owner decides] · *Effective date:* [owner decides]

**Short version.** Hardware AI Studio works on your computer and sends us nothing. When you use it from an AI assistant, that assistant's provider receives what you type and the results of the Studio tools it calls.

**What stays on your computer.** Your projects, drawings, simulated signals, approvals, exported files, logs and backups. The simulator and the CAD kernel run locally and make no network connection.

**What goes to your assistant's provider.** The arguments and results of each tool call. That includes project names, dimensions, design findings, simulated values, pictures of the model, and the local address of the Studio window, which only works on your own computer. Studio replaces the folder paths that it generates itself (where drawings, exports and the app are) with short labels such as `<workspace>`, because such a path usually contains your Windows account name. Text that you type, or put in a project's name or notes, is sent as you wrote it. The provider's own privacy terms and your settings there apply. If you do not want a project to be seen by the provider, do not ask an assistant about it; you can still work on it in the Studio window.

**What we collect.** Nothing. There is no telemetry, no crash reporting, no account, no advertising and no cookie on the Studio page. If you write to support, we receive what you choose to send.

**The download page.** The page itself sets no cookie and loads nothing from third parties. The company that hosts it may keep ordinary access logs. [Owner: name the host.]

**Keeping and deleting.** Studio deletes nothing of yours by itself, except that it keeps only the newest 20 install logs. Everything is under `%LOCALAPPDATA%\HardwareStudioAI`: `workspaces` (projects, and the pictures you brought in), `sao-luu` (backups made before an update, a connection or a disconnection), `nhat-ky-cai` (install logs) and one `phien-…` folder per session (session log, sample projects). The session log contains folder paths with your Windows account name, so read it before you send it to anyone. **A backup can contain a complete copy of your assistant's settings file, including keys that you entered there for other tools.** It stays on your computer and only your Windows account can open it. Uninstalling removes the app and keeps these folders. To delete everything, uninstall, then delete the folder. If Studio ever failed to open, it also left one page, `hardware-studio-loi.html`, in your temporary folder. Exported files are where you chose to put them. What an assistant's provider has stored must be deleted with that provider.

**Children.** [Owner decides who Studio is offered to. Until then, no statement is made that it is suitable for or directed to children.]

**Changes.** We will change this page and its date before a version of Studio behaves differently.
