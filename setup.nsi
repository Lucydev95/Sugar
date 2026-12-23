Unicode true
!define VERSION "1.1.0"
SetCompressor /SOLID zlib
Name "-Sugar-"
OutFile "../../output/Sugar-${VERSION}-Setup-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\-Sugar-"
; Updates go to the folder that was chosen for the installed version.
InstallDirRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SugarChat" "UninstallString"
RequestExecutionLevel user
; A file that cannot be written must stop setup instead of being left out.
AllowSkipFiles off
!include "MUI2.nsh"
!include "Sections.nsh"
!define MUI_ICON "sugar.ico"
!define MUI_UNICON "sugar.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "wizard.bmp"
!define MUI_WELCOMEPAGE_TITLE "Welcome to -Sugar-"
!define MUI_WELCOMEPAGE_TEXT "Chat, talk and share your screen with friends.$\r$\n$\r$\nSetup installs Sugar for your Windows account. Close Sugar before continuing. If you used Sugar here before, your saved rooms, chats and settings are kept."
!define MUI_COMPONENTSPAGE_TEXT_TOP "Sugar includes a Start menu entry and support for invitation links. Choose whether to keep a shortcut on your desktop."
!define MUI_FINISHPAGE_TITLE "Sugar is ready"
!define MUI_FINISHPAGE_RUN "$INSTDIR\-Sugar-.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Launch -Sugar-"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE un.askData
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!include "FileFunc.nsh"
!include "swap.nsh"
; The person's own data. See the profile in app/main.js.
Var EraseData
!define DATA "$APPDATA\-Sugar-"
!define OLDDATA "$APPDATA\Rally"
Section "Sugar desktop app" core
SectionIn RO
; An exchange that stopped halfway was undone in .onInit, if possible. Its
; files are needed, so do not start another one.
IfFileExists "${WORK}\journal" 0 +2
Abort
Call clearWork
SetOutPath "${WORK}\new"
ClearErrors
File /r "windows\*"
WriteUninstaller "${WORK}\new\Uninstall.exe"
WriteUninstaller "${WORK}\repair.exe"
SetOutPath "$INSTDIR"
StrCpy $R9 ""
IfErrors 0 +2
StrCpy $R9 "files"
!insertmacro SugarFiles FlushFile
${If} $R9 == ""
${AndIf} ${FileExists} "$INSTDIR\-Sugar-.exe"
  DetailPrint "Testing the new version"
  Call testNew
  ${If} $R0 != "0"
    StrCpy $R9 "self-test"
  ${Else}
    Call waitClosed
    ${If} $R0 != "0"
      StrCpy $R9 "busy"
    ${EndIf}
  ${EndIf}
${EndIf}
${If} $R9 == ""
  DetailPrint "Replacing the files"
  CreateDirectory "${WORK}\old"
  !insertmacro SugarFolders MakeOldDir
  !insertmacro SugarFolders MakeDir
  ; If the computer stops during the exchange, the next sign-in undoes it.
  WriteRegStr HKCU "${RUNONCE}" "SugarRepair" '"${WORK}\repair.exe" /S /REPAIR'
  FileOpen $R2 "${WORK}\journal" w
  FileWrite $R2 "${VERSION}"
  FileClose $R2
  Push "${WORK}\journal"
  Call flushFile
  StrCpy $SwapStarted 1
  !insertmacro SugarFiles SwapFile
${EndIf}
${If} $R9 != ""
  Call keepOld
  ${If} $R4 == "self-test"
    MessageBox MB_OK|MB_ICONSTOP "Sugar ${VERSION} did not start in a test on this computer. Your installed version was kept." /SD IDOK
  ${Else}
    MessageBox MB_OK|MB_ICONSTOP "The files could not be replaced. Your installed version was kept. Quit Sugar and try again." /SD IDOK
  ${EndIf}
  Abort
${EndIf}
Delete "${WORK}\journal"
Call clearWork
WriteRegStr HKCU "Software\Classes\sugar" "" "URL:Sugar invitation"
WriteRegStr HKCU "Software\Classes\sugar" "URL Protocol" ""
WriteRegStr HKCU "Software\Classes\sugar\DefaultIcon" "" '"$INSTDIR\-Sugar-.exe",0'
WriteRegStr HKCU "Software\Classes\sugar\shell\open\command" "" '"$INSTDIR\-Sugar-.exe" -- "%1"'
CreateShortcut "$SMPROGRAMS\-Sugar-.lnk" "$INSTDIR\-Sugar-.exe" "" "$INSTDIR\sugar.ico"
CreateShortcut "$SMPROGRAMS\Restore Sugar.lnk" "$INSTDIR\-Sugar-.exe" "--restore-window" "$INSTDIR\sugar.ico"
WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SugarChat" "DisplayName" "-Sugar-"
WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SugarChat" "DisplayVersion" "${VERSION}"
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
; Used after going back to an older version, so Sugar comes back by itself.
Section -Reopen
  Call reopen
SectionEnd
Function reopen
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/REOPEN" $1
  IfErrors done
  IfSilent 0 done
  SetOutPath "$INSTDIR"
  Exec '"$INSTDIR\-Sugar-.exe"'
  done:
FunctionEnd
Function .onInstFailed
  ; Also reached when the disk is full while unpacking.
  ${IfNot} ${FileExists} "${WORK}\failed.txt"
    StrCpy $R9 "files"
    Call keepOld
  ${EndIf}
  Call reopen
FunctionEnd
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
  ; Only the repair tool of an interrupted setup knows all files it moved.
  ${If} ${FileExists} "${WORK}\journal"
    ExecWait '"${WORK}\repair.exe" /S /REPAIR _?=${WORK}'
  ${EndIf}
  StrCpy $R0 0
  Call onlyOne
  IfFileExists "$INSTDIR\-Sugar-.exe" 0 newInstall
  IfFileExists "$DESKTOP\-Sugar-.lnk" newInstall 0
  !insertmacro UnselectSection ${desktop}
  newInstall:
FunctionEnd
Function un.onInit
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/REPAIR" $1
  IfErrors remove
  ; Started by Windows at sign-in, or by Sugar, from the sugar-update folder.
  StrCpy $R0 180
  Call un.onlyOne
  ${GetParent} "$INSTDIR" $INSTDIR
  Call un.undoSwap
  Call un.clearWork
  ClearErrors
  ${GetOptions} $0 "/REOPEN" $1
  IfErrors +2
  Exec '"$INSTDIR\-Sugar-.exe" --after-repair'
  Quit
  remove:
  StrCpy $R0 0
  Call un.onlyOne
  ; Without a window nobody is asked, and nothing of the person is deleted.
  StrCpy $EraseData 0
FunctionEnd
; Asked when the person presses Uninstall. "Yes" is always the safe answer.
Function un.askData
  StrCpy $EraseData 0
  Call un.waitClosed
  ${If} $R0 != "0"
    Abort
  ${EndIf}
  ${IfNot} ${FileExists} "${DATA}\*.*"
  ${AndIfNot} ${FileExists} "${OLDDATA}\rooms\*.*"
    Return
  ${EndIf}
  MessageBox MB_YESNOCANCEL|MB_ICONQUESTION "Do you want to keep your chats, servers and settings on this computer?$\r$\n$\r$\nYes: they come back when you install Sugar again.$\r$\nNo: they are deleted together with Sugar." IDYES keep IDNO sure
  Abort
  sure:
  MessageBox MB_YESNO|MB_ICONEXCLAMATION|MB_DEFBUTTON2 "Delete everything for good?$\r$\n$\r$\nThis deletes your chats, private messages, settings and every server you host on this computer, for all of its members. It cannot be undone. Files, clips and backups you saved elsewhere stay." IDYES erase
  Abort
  erase:
  StrCpy $EraseData 1
  keep:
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
DeleteRegValue HKCU "${RUNONCE}" "SugarRepair"
RMDir /r "${WORK}"
RMDir "$INSTDIR"
${If} $EraseData == 1
  DetailPrint "Deleting your chats, servers and settings"
  StrCpy $R1 0
  ; Virus scanners can hold a file for a moment.
  ${Do}
    RMDir /r "${DATA}"
    ; Profiles from before the app was called Sugar.
    ${If} ${FileExists} "${OLDDATA}\rooms\*.*"
      RMDir /r "${OLDDATA}"
    ${EndIf}
    ${IfNot} ${FileExists} "${DATA}\*.*"
    ${AndIfNot} ${FileExists} "${OLDDATA}\rooms\*.*"
      ${ExitDo}
    ${EndIf}
    IntOp $R1 $R1 + 1
    ${If} $R1 >= 20
      MessageBox MB_OK|MB_ICONEXCLAMATION "Some of your data could not be deleted. You can delete this folder yourself:$\r$\n${DATA}" /SD IDOK
      ${ExitDo}
    ${EndIf}
    Sleep 500
  ${Loop}
${EndIf}
SectionEnd
