; SPDX-License-Identifier: MIT
; Bộ cài .exe cho riêng một tài khoản Windows x64. Không xin quyền quản trị, không tải gì, không có mã cài riêng:
; nó mở đúng thư mục trong gói ZIP nội bộ ra chỗ tạm rồi gọi node.exe của gói chạy bo-cai/.../cai.mjs, cùng giao
; dịch, sao lưu và lối quay lại với Cai-dat.cmd. Dựng bằng dung-exe.mjs, không gọi makensis bằng tay.
;
;   Setup.exe /S [/DOIBAN=1] [/PLUGIN=1]    cài im lặng; mã thoát 0 đạt, 1 hỏng, 3 thiếu điều kiện
;   go-cai-dat.exe /S                       gỡ im lặng, giữ bản vẽ và bản sao lưu
Unicode true
ManifestDPIAware true
ManifestSupportedOS Win10
RequestExecutionLevel user
!ifdef NHANH ; chỉ khi thử bộ cài: nén nhanh, tệp to
  SetCompressor zlib
!else
  SetCompressor /SOLID lzma
  SetCompressorDictSize 64
!endif
AllowSkipFiles off
AutoCloseWindow false
ShowInstDetails show
ShowUninstDetails show
BrandingText " "
!ifdef KY
  !uninstfinalize '${KY} "%1"' = 0
  !define KY_EN "The installer is signed; check the publisher name before you run it."
  !define KY_VI "Bộ cài có chữ ký; xem tên nhà phát hành trước khi chạy."
!else
  !define KY_EN "It is not signed, so use it only if the project owner gave it to you."
  !define KY_VI "Bản này chưa ký, chỉ dùng khi chính chủ dự án đưa cho bạn."
!endif

!define TEN "Hardware AI Studio"
!define KHOA "Software\Microsoft\Windows\CurrentVersion\Uninstall\HardwareAIStudio"
!define CAI "bo-cai\apps\connect\installer\cai.mjs"
Name "${TEN}"
OutFile "${RA}"
Icon "${HINH}"
UninstallIcon "${HINH}"
VIProductVersion "${SO}.0"
VIAddVersionKey /LANG=0 "ProductName" "${TEN}"
VIAddVersionKey /LANG=0 "FileDescription" "${TEN} Setup (${KENH})"
VIAddVersionKey /LANG=0 "FileVersion" "${SO}"
VIAddVersionKey /LANG=0 "ProductVersion" "${BAN}"
VIAddVersionKey /LANG=0 "CompanyName" "${NHA}"
VIAddVersionKey /LANG=0 "LegalCopyright" "MIT, xem LICENSES trong thu muc cai"

!include MUI2.nsh
!include LogicLib.nsh
!include FileFunc.nsh
!include TextFunc.nsh
!include x64.nsh
!include WinVer.nsh

!define MUI_ICON "${HINH}"
!define MUI_UNICON "${HINH}"
!define MUI_WELCOMEFINISHPAGE_BITMAP "${BEN}"
!define MUI_ABORTWARNING
!define MUI_COMPONENTSPAGE_SMALLDESC
!define MUI_WELCOMEPAGE_TITLE "$(ChaoTen)"
!define MUI_WELCOMEPAGE_TEXT "$(Chao)"
!define MUI_FINISHPAGE_NOAUTOCLOSE
!define MUI_FINISHPAGE_TITLE "$(XongTen)"
!define MUI_FINISHPAGE_TEXT "$(Xong)"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!define MUI_UNCONFIRMPAGE_TEXT_TOP "$(GoHoi)"
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "Vietnamese"

LangString ChaoTen ${LANG_ENGLISH} "Hardware AI Studio ${SO}, ${KENH}"
LangString ChaoTen ${LANG_VIETNAMESE} "Hardware AI Studio ${SO}, ${KENH}"
LangString Chao ${LANG_ENGLISH} "Installs for this Windows account only. No administrator rights, no download, no change to any assistant's settings.$\r$\n$\r$\nCAD and simulation run on this PC. When you use Studio from an AI assistant, what you type and the tool results go to that assistant's own service.$\r$\n$\r$\nThis is an internal test build. ${KY_EN} The Studio window is in Vietnamese."
LangString Chao ${LANG_VIETNAMESE} "Cài cho riêng tài khoản Windows này. Không cần quyền quản trị, không tải thêm gì, không đổi cấu hình của trợ lý nào.$\r$\n$\r$\nCAD và mô phỏng chạy trên máy này. Khi bạn dùng Studio từ một trợ lý AI, nội dung bạn gõ và kết quả công cụ được gửi tới dịch vụ của trợ lý đó.$\r$\n$\r$\nĐây là bản kiểm thử nội bộ. ${KY_VI}"
LangString XongTen ${LANG_ENGLISH} "Installed"
LangString XongTen ${LANG_VIETNAMESE} "Đã cài xong"
LangString Xong ${LANG_ENGLISH} "Studio has opened in your browser. On the connection screen (Kết nối) choose the assistant you use.$\r$\n$\r$\nIf you use a plugin instead, close your assistant completely and open it again.$\r$\n$\r$\nOpen Studio later from the Start menu. Remove it in Settings, Apps."
LangString Xong ${LANG_VIETNAMESE} "Studio đã mở trong trình duyệt. Vào màn Kết nối, bấm Nối cạnh trợ lý bạn dùng.$\r$\n$\r$\nNếu bạn dùng plugin, hãy đóng hẳn trợ lý rồi mở lại.$\r$\n$\r$\nLần sau mở từ Start Menu. Muốn gỡ thì vào Settings, Apps."
LangString Phan1 ${LANG_ENGLISH} "Hardware AI Studio"
LangString Phan1 ${LANG_VIETNAMESE} "Hardware AI Studio"
LangString Phan2 ${LANG_ENGLISH} "For assistant plugins: add Studio to this account's Path"
LangString Phan2 ${LANG_VIETNAMESE} "Cho plugin của trợ lý: thêm Studio vào Path của tài khoản này"
LangString Noi1 ${LANG_ENGLISH} "The app, its CAD and simulation servers, and a Start menu shortcut."
LangString Noi1 ${LANG_VIETNAMESE} "Ứng dụng, hai máy chủ CAD và mô phỏng, và lối tắt trong Start Menu."
LangString Noi2 ${LANG_ENGLISH} "Only for the Claude, Antigravity or Codex plugin. Adds one Studio folder to this account's Path so the plugin can find Studio. You can turn it off later in Cai-dat.cmd."
LangString Noi2 ${LANG_VIETNAMESE} "Chỉ cần khi dùng plugin cho Claude, Antigravity hoặc Codex. Thêm một thư mục của Studio vào Path của riêng tài khoản này để plugin tìm thấy. Tắt lại được trong Cai-dat.cmd."
LangString May ${LANG_ENGLISH} "Hardware AI Studio needs 64-bit Windows 10 or 11 on an x64 processor. Nothing was installed."
LangString May ${LANG_VIETNAMESE} "Hardware AI Studio cần Windows 10 hoặc 11, 64 bit, bộ xử lý x64. Chưa cài gì."
LangString Khac ${LANG_ENGLISH} "Another Studio version is installed on this account. Replace it? Your drawings are backed up first, and you can go back with Cai-dat.cmd, choice 6."
LangString Khac ${LANG_VIETNAMESE} "Tài khoản này đang có một bản Studio khác. Đổi sang bản này? Bản vẽ được sao lưu trước, và quay lại được bằng Cai-dat.cmd, lựa chọn 6."
LangString Hong ${LANG_ENGLISH} "Installation stopped. Nothing else was changed. The reason, in Vietnamese:"
LangString Hong ${LANG_VIETNAMESE} "Bộ cài đã dừng. Lý do:"
LangString NhatKy ${LANG_ENGLISH} "Full log:"
LangString NhatKy ${LANG_VIETNAMESE} "Nhật ký đầy đủ:"
LangString GoHoi ${LANG_ENGLISH} "Removes the app and the two entries it added to your assistants. Your drawings and backups stay."
LangString GoHoi ${LANG_VIETNAMESE} "Gỡ ứng dụng và hai mục nó đã thêm vào các trợ lý. Bản vẽ và bản sao lưu được giữ."
LangString ThieuBo ${LANG_ENGLISH} "The removal tools are missing, so nothing was removed. Run the installer again, then uninstall. Your drawings are untouched."
LangString ThieuBo ${LANG_VIETNAMESE} "Thiếu bộ công cụ gỡ nên chưa gỡ gì. Chạy lại tệp cài rồi gỡ lần nữa. Bản vẽ còn nguyên."
LangString DangCai ${LANG_ENGLISH} "Checking every file, then installing. This usually takes under a minute."
LangString DangCai ${LANG_VIETNAMESE} "Đang so từng tệp rồi cài. Thường chưa tới một phút."

Var Goc       ; thư mục của Studio cho tài khoản này
Var NhatKyTep
Var DoiBan
Var Ma

; Cùng cách tìm với bộ cài và lệnh cho plugin: biến môi trường trước, rồi thư mục hồ sơ của Windows.
!macro TimGoc
  ReadEnvStr $Goc HARDWARE_STUDIO_HOME
  ${If} $Goc == ""
    ReadEnvStr $Goc LOCALAPPDATA
    ${If} $Goc == ""
      StrCpy $Goc $LOCALAPPDATA
    ${EndIf}
    StrCpy $Goc "$Goc\HardwareStudioAI"
  ${EndIf}
!macroend

; Câu ngắn mà cai.mjs để lại cạnh nhật ký, UTF-16LE. Trả trong $0.
!macro DocNgan
  StrCpy $0 ""
  ClearErrors
  FileOpen $1 "$NhatKyTep.ngan.txt" r
  ${IfNot} ${Errors}
    ${Do}
      FileReadUTF16LE $1 $2
      ${If} ${Errors}
        ${ExitDo}
      ${EndIf}
      StrCpy $0 "$0$2"
    ${Loop}
    FileClose $1
  ${EndIf}
!macroend

Function .onInit
  SetSilent normal
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/S" $1
  ${IfNot} ${Errors}
    SetSilent silent
  ${EndIf}
  ${IfNot} ${Silent}
    !insertmacro MUI_LANGDLL_DISPLAY
  ${EndIf}
  ${IfNot} ${RunningX64}
  ${OrIfNot} ${AtLeastWin10}
    MessageBox MB_OK|MB_ICONSTOP "$(May)" /SD IDOK
    SetErrorLevel 3
    Quit
  ${EndIf}
  StrCpy $DoiBan ""
  ClearErrors
  ${GetOptions} $0 "/DOIBAN=" $1
  ${IfNot} ${Errors}
  ${AndIf} $1 == "1"
    StrCpy $DoiBan " --doi-ban"
  ${EndIf}
  Call ChonPlugin
FunctionEnd

Section "$(Phan1)" PHAN_CHINH
  SectionIn RO
  !insertmacro TimGoc
  InitPluginsDir
  StrCpy $NhatKyTep "$PLUGINSDIR\nhat-ky.txt"
  SetDetailsPrint none
  SetOutPath "$PLUGINSDIR\g"
  File /r "${GOI}\*.*"
  SetDetailsPrint both
  SetOutPath "$PLUGINSDIR"
  DetailPrint "$(DangCai)"
  ; Đang có bản khác thì hỏi trước. Cài im lặng thì không tự đổi.
  nsExec::Exec '"$PLUGINSDIR\g\ung-dung\app\node\node.exe" "$PLUGINSDIR\g\${CAI}" truoc'
  Pop $Ma
  ${If} $Ma == 10
  ${AndIf} $DoiBan == ""
    MessageBox MB_YESNO|MB_ICONQUESTION "$(Khac)" /SD IDNO IDYES doi
    SetErrorLevel 3
    Abort
    doi:
    StrCpy $DoiBan " --doi-ban"
  ${EndIf}
  nsExec::Exec '"$PLUGINSDIR\g\ung-dung\app\node\node.exe" "$PLUGINSDIR\g\${CAI}" install --ghi "$NhatKyTep"$DoiBan'
  Pop $Ma
  CreateDirectory "$Goc\nhat-ky-cai"
  CopyFiles /SILENT "$NhatKyTep" "$Goc\nhat-ky-cai\bo-cai-exe.txt"
  ${If} $Ma != 0
    !insertmacro DocNgan
    DetailPrint "$0"
    MessageBox MB_OK|MB_ICONSTOP "$(Hong)$\r$\n$\r$\n$0$\r$\n$\r$\n$(NhatKy) $Goc\nhat-ky-cai\bo-cai-exe.txt" /SD IDOK
    ${If} $Ma == 3
      SetErrorLevel 3
    ${Else}
      SetErrorLevel 1
    ${EndIf}
    Abort
  ${EndIf}
  SetOutPath "$Goc\go"
  WriteUninstaller "$Goc\go\go-cai-dat.exe"
  WriteRegStr HKCU "${KHOA}" "DisplayName" "${TEN}"
  WriteRegStr HKCU "${KHOA}" "DisplayVersion" "${BAN}"
  WriteRegStr HKCU "${KHOA}" "Publisher" "${NHA}"
  WriteRegStr HKCU "${KHOA}" "DisplayIcon" "$Goc\go\go-cai-dat.exe"
  WriteRegStr HKCU "${KHOA}" "InstallLocation" "$Goc"
  WriteRegStr HKCU "${KHOA}" "UninstallString" '"$Goc\go\go-cai-dat.exe"'
  WriteRegStr HKCU "${KHOA}" "QuietUninstallString" '"$Goc\go\go-cai-dat.exe" /S'
  WriteRegDWORD HKCU "${KHOA}" "NoModify" 1
  WriteRegDWORD HKCU "${KHOA}" "NoRepair" 1
  SectionGetSize ${PHAN_CHINH} $0
  WriteRegDWORD HKCU "${KHOA}" "EstimatedSize" $0
SectionEnd

Section /o "$(Phan2)" PHAN_PLUGIN
  nsExec::Exec '"$PLUGINSDIR\g\ung-dung\app\node\node.exe" "$PLUGINSDIR\g\${CAI}" plugin on --ghi "$NhatKyTep"'
  Pop $Ma
  !insertmacro DocNgan
  DetailPrint "$0"
  ${If} $Ma != 0
    MessageBox MB_OK|MB_ICONEXCLAMATION "$0" /SD IDOK
    SetErrorLevel 1
  ${EndIf}
SectionEnd

Function ChonPlugin
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/PLUGIN=" $1
  ${IfNot} ${Errors}
  ${AndIf} $1 == "1"
    !insertmacro SelectSection ${PHAN_PLUGIN}
  ${EndIf}
FunctionEnd

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${PHAN_CHINH} "$(Noi1)"
  !insertmacro MUI_DESCRIPTION_TEXT ${PHAN_PLUGIN} "$(Noi2)"
!insertmacro MUI_FUNCTION_DESCRIPTION_END

Section "Uninstall"
  ; Gốc là thư mục cha của chính tệp gỡ, không tính lại từ biến môi trường: biến đổi sau khi cài thì sẽ gỡ nhầm chỗ.
  ${GetParent} $INSTDIR $Goc
  System::Call 'kernel32::SetEnvironmentVariable(t "HARDWARE_STUDIO_HOME", t "$Goc")'
  InitPluginsDir
  StrCpy $NhatKyTep "$PLUGINSDIR\nhat-ky.txt"
  ; Bộ công cụ của lần cài gần nhất, do lệnh cho plugin và bộ cài cùng ghi.
  StrCpy $2 ""
  ClearErrors
  FileOpen $1 "$Goc\bin\ban.txt" r
  ${IfNot} ${Errors}
    FileRead $1 $2
    FileClose $1
    ${TrimNewLines} $2 $2
  ${EndIf}
  ; Tệp đó có thể chưa bao giờ ghi được. Bộ nào còn đủ trong cong-cu cũng gỡ được.
  ${If} $2 == ""
  ${OrIfNot} ${FileExists} "$Goc\cong-cu\$2\${CAI}"
    StrCpy $2 ""
    FindFirst $1 $3 "$Goc\cong-cu\*.*"
    ${DoWhile} $3 != ""
      ${If} $3 != "."
      ${AndIf} $3 != ".."
      ${AndIf} ${FileExists} "$Goc\cong-cu\$3\node.exe"
      ${AndIf} ${FileExists} "$Goc\cong-cu\$3\${CAI}"
        StrCpy $2 $3
      ${EndIf}
      FindNext $1 $3
    ${Loop}
    FindClose $1
  ${EndIf}
  ${If} $2 == ""
    ; Không còn công cụ nào mà ứng dụng còn đó: dừng, giữ mục trong Settings, Apps. Đi tiếp là báo đã gỡ trong khi chưa.
    ${If} ${FileExists} "$Goc\versions\*.*"
      MessageBox MB_OK|MB_ICONSTOP "$(ThieuBo)" /SD IDOK
      SetErrorLevel 3
      Abort
    ${EndIf}
  ${Else}
    ; Chạy từ bản chép tạm: node.exe đang chạy thì Windows không cho xóa chính nó.
    SetDetailsPrint none
    CreateDirectory "$PLUGINSDIR\c"
    CopyFiles /SILENT "$Goc\cong-cu\$2\*.*" "$PLUGINSDIR\c"
    SetDetailsPrint both
    nsExec::Exec '"$PLUGINSDIR\c\node.exe" "$PLUGINSDIR\c\${CAI}" uninstall --ghi "$NhatKyTep"'
    Pop $Ma
    CopyFiles /SILENT "$NhatKyTep" "$Goc\nhat-ky-cai\go-cai-dat.txt"
    !insertmacro DocNgan
    DetailPrint "$0"
    ${If} $Ma != 0
      MessageBox MB_OK|MB_ICONSTOP "$0$\r$\n$\r$\n$(NhatKy) $Goc\nhat-ky-cai\go-cai-dat.txt" /SD IDOK
      SetErrorLevel $Ma
      Abort
    ${EndIf}
  ${EndIf}
  RMDir /r "$Goc\cong-cu"
  RMDir /r "$Goc\cua-noi"
  RMDir /r "$Goc\bin"
  Delete "$Goc\go\go-cai-dat.exe"
  RMDir "$Goc\go"
  DeleteRegKey HKCU "${KHOA}"
SectionEnd

Function un.onInit
  ${IfNot} ${Silent}
    !insertmacro MUI_UNGETLANGUAGE
  ${EndIf}
FunctionEnd
