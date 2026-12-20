Unicode true
Name "-Sugar-"
OutFile "../../output/Sugar-0.8.0-Setup-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\-Sugar-"
RequestExecutionLevel user
Icon "sugar.ico"
UninstallIcon "sugar.ico"
SetCompressor /SOLID zlib
!include "FileFunc.nsh"
Function .onInit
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
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles
Section
SetOutPath "$INSTDIR"
File /r "windows\*"
WriteRegStr HKCU "Software\Classes\sugar" "" "URL:Sugar invitation"
WriteRegStr HKCU "Software\Classes\sugar" "URL Protocol" ""
WriteRegStr HKCU "Software\Classes\sugar\DefaultIcon" "" '"$INSTDIR\-Sugar-.exe",0'
WriteRegStr HKCU "Software\Classes\sugar\shell\open\command" "" '"$INSTDIR\-Sugar-.exe" -- "%1"'
WriteUninstaller "$INSTDIR\Uninstall.exe"
CreateShortcut "$SMPROGRAMS\-Sugar-.lnk" "$INSTDIR\-Sugar-.exe" "" "$INSTDIR\sugar.ico"
CreateShortcut "$DESKTOP\-Sugar-.lnk" "$INSTDIR\-Sugar-.exe" "" "$INSTDIR\sugar.ico"
WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SugarChat" "DisplayName" "-Sugar-"
WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SugarChat" "DisplayVersion" "0.8.0"
WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SugarChat" "UninstallString" '"$INSTDIR\Uninstall.exe"'
SectionEnd
Section "Uninstall"
Delete "$SMPROGRAMS\-Sugar-.lnk"
Delete "$DESKTOP\-Sugar-.lnk"
DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SugarChat"
ReadRegStr $0 HKCU "Software\Classes\sugar\shell\open\command" ""
StrCmp $0 '"$INSTDIR\-Sugar-.exe" -- "%1"' 0 +2
DeleteRegKey HKCU "Software\Classes\sugar"
!include "remove.nsh"
Delete "$INSTDIR\Uninstall.exe"
RMDir "$INSTDIR"
SectionEnd
