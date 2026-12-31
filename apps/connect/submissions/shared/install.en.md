# Install, update, uninstall

**Draft.** The download address, the file's SHA-256 and the publisher name come from `owner-values.json`; until the owner fills them in there is no public download.

## Install

1. Download `Hardware-AI-Studio-Setup-….exe` from the download page. Compare its SHA-256 with the value the project owner published in a second place.
2. Open it. Windows shows the publisher's name if the file is signed. The internal build is not signed; use it only if the project owner gave it to you directly. Do not turn off Windows protection for it.
3. Tick **For assistant plugins** if you will use the plugin; it is off by default. It adds `%LOCALAPPDATA%\HardwareStudioAI\bin` to the Path of your account only.
4. Studio opens in your browser when it is done.
5. Install the plugin in your assistant, close the assistant completely, and open it again.

No administrator rights, no Node.js, no Git, no download during installation. The installer does not change any assistant's settings.

Silent install: `Hardware-AI-Studio-Setup-….exe /S /PLUGIN=1`. Exit code 0 means installed; anything else means it was not.

## Update

Close Studio and your assistants, then run the new installer. The previous version is kept so that you can go back: open the newest folder under `%LOCALAPPDATA%\HardwareStudioAI\cong-cu`, run `Cai-dat.cmd` and choose 6. Drawings are not converted or moved.

## Uninstall

1. Remove the plugin in your assistant.
2. Windows Settings, Apps, Hardware AI Studio, Uninstall. This removes the program, the Start menu entry and the Path entry it added.
3. Drawings stay in `%LOCALAPPDATA%\HardwareStudioAI\workspaces`. Delete that folder yourself if you no longer want them.
