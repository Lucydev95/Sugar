Unicode true
Name "-Sugar-"
OutFile "../../output/Sugar-0.4.0-Setup-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\-Sugar-"
RequestExecutionLevel user
Icon "sugar.ico"
UninstallIcon "sugar.ico"
SetCompressor /SOLID zlib
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles
Section
SetOutPath "$INSTDIR"
File /r "windows\*"
WriteUninstaller "$INSTDIR\Uninstall.exe"
CreateShortcut "$SMPROGRAMS\-Sugar-.lnk" "$INSTDIR\-Sugar-.exe" "" "$INSTDIR\sugar.ico"
CreateShortcut "$DESKTOP\-Sugar-.lnk" "$INSTDIR\-Sugar-.exe" "" "$INSTDIR\sugar.ico"
WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SugarChat" "DisplayName" "-Sugar-"
WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SugarChat" "DisplayVersion" "0.4.0"
WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SugarChat" "UninstallString" '"$INSTDIR\Uninstall.exe"'
SectionEnd
Section "Uninstall"
Delete "$SMPROGRAMS\-Sugar-.lnk"
Delete "$DESKTOP\-Sugar-.lnk"
DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SugarChat"
!include "remove.nsh"
Delete "$INSTDIR\Uninstall.exe"
RMDir "$INSTDIR"
SectionEnd
