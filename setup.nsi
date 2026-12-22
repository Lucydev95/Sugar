Unicode true
SetCompressor /SOLID zlib
Name "-Sugar-"
OutFile "../../output/Sugar-0.9.1-Setup-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\-Sugar-"
RequestExecutionLevel user
!include "MUI2.nsh"
!include "Sections.nsh"
!define MUI_ICON "sugar.ico"
!define MUI_UNICON "sugar.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "wizard.bmp"
!define MUI_WELCOMEPAGE_TITLE "Welcome to -Sugar-"
!define MUI_WELCOMEPAGE_TEXT "Chat, talk and share your screen with friends.$\r$\n$\r$\nSetup installs Sugar for your Windows account. Close Sugar before continuing. Your saved rooms and settings will stay in place."
!define MUI_COMPONENTSPAGE_TEXT_TOP "Sugar includes a Start menu entry and support for invitation links. Choose whether to keep a shortcut on your desktop."
!define MUI_FINISHPAGE_TITLE "Sugar is ready"
!define MUI_FINISHPAGE_RUN "$INSTDIR\-Sugar-.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Launch -Sugar-"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!include "FileFunc.nsh"
Section "Sugar desktop app" core
SectionIn RO
SetOutPath "$INSTDIR"
File /r "windows\*"
WriteRegStr HKCU "Software\Classes\sugar" "" "URL:Sugar invitation"
WriteRegStr HKCU "Software\Classes\sugar" "URL Protocol" ""
WriteRegStr HKCU "Software\Classes\sugar\DefaultIcon" "" '"$INSTDIR\-Sugar-.exe",0'
WriteRegStr HKCU "Software\Classes\sugar\shell\open\command" "" '"$INSTDIR\-Sugar-.exe" -- "%1"'
WriteUninstaller "$INSTDIR\Uninstall.exe"
CreateShortcut "$SMPROGRAMS\-Sugar-.lnk" "$INSTDIR\-Sugar-.exe" "" "$INSTDIR\sugar.ico"
CreateShortcut "$SMPROGRAMS\Restore Sugar.lnk" "$INSTDIR\-Sugar-.exe" "--restore-window" "$INSTDIR\sugar.ico"
WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SugarChat" "DisplayName" "-Sugar-"
WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SugarChat" "DisplayVersion" "0.9.1"
WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SugarChat" "UninstallString" '"$INSTDIR\Uninstall.exe"'
SectionEnd
Section "Desktop shortcut" desktop
CreateShortcut "$DESKTOP\-Sugar-.lnk" "$INSTDIR\-Sugar-.exe" "" "$INSTDIR\sugar.ico"
SectionEnd
Section -Preferences
  ${IfNot} ${SectionIsSelected} ${desktop}
    Delete "$DESKTOP\-Sugar-.lnk"
  ${EndIf}
SectionEnd
!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${core} "Install voice, screen sharing, chat and local hosting for your Windows account."
  !insertmacro MUI_DESCRIPTION_TEXT ${desktop} "Place a Sugar shortcut on your desktop. Clear this option to remove an existing shortcut."
!insertmacro MUI_FUNCTION_DESCRIPTION_END
Function .onInit
  IfFileExists "$INSTDIR\-Sugar-.exe" 0 newInstall
  IfFileExists "$DESKTOP\-Sugar-.lnk" newInstall 0
  !insertmacro UnselectSection ${desktop}
  newInstall:
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/WAITPID=" $1
  IfErrors done
  System::Call 'kernel32::OpenProcess(i 0x00100000, i 0, i r1) p.r2'
  StrCmp $2 0 done
  System::Call 'kernel32::WaitForSingleObject(p r2, i 30000) i.r3'
  System::Call 'kernel32::CloseHandle(p r2)'
  StrCmp $3 0 done
  Abort
  done:
FunctionEnd
Section "Uninstall"
Delete "$SMPROGRAMS\-Sugar-.lnk"
Delete "$SMPROGRAMS\Restore Sugar.lnk"
Delete "$DESKTOP\-Sugar-.lnk"
DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SugarChat"
DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Sugar"
DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "Sugar"
ReadRegStr $0 HKCU "Software\Classes\sugar\shell\open\command" ""
StrCmp $0 '"$INSTDIR\-Sugar-.exe" -- "%1"' 0 +2
DeleteRegKey HKCU "Software\Classes\sugar"
!include "remove.nsh"
Delete "$INSTDIR\Uninstall.exe"
RMDir "$INSTDIR"
SectionEnd
