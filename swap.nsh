; Exchanges the installed files for new ones without ever losing the old set.
;
;   $INSTDIR\sugar-update\new      the complete new version
;   $INSTDIR\sugar-update\old      files of the old version, while exchanging
;   $INSTDIR\sugar-update\journal  exists only during the exchange
;
; Every file moves by renaming. For each one, the places where it exists tell
; how far the exchange got, so undoing works from any point, also twice.
; files.nsh is written by package.sh and lists every file and folder.
!include "LogicLib.nsh"
!include "files.nsh"
Var SwapStarted
!define WORK "$INSTDIR\sugar-update"
!define RUNONCE "Software\Microsoft\Windows\CurrentVersion\RunOnce"

!macro MakeOldDir path
  CreateDirectory "${WORK}\old\${path}"
!macroend
!macro MakeDir path
  CreateDirectory "$INSTDIR\${path}"
!macroend
!macro RemoveDir path
  RMDir "$INSTDIR\${path}"
!macroend
!macro FlushFile path
  Push "${WORK}\new\${path}"
  Call flushFile
!macroend
!macro SwapFile path
  Push "${path}"
  Call swapFile
!macroend
!macro UndoFile path
  Push "${path}"
  Call undoFile
!macroend
!macro un.UndoFile path
  Push "${path}"
  Call un.undoFile
!macroend

; Used by both setup and the repair tool. $R9 is empty as long as all is well.
!macro SwapFunctions un
; Moves $R6 to $R7. Virus scanners can hold a new file for a moment.
Function ${un}moveFile
  StrCpy $R8 0
  again:
  ClearErrors
  Rename "$R6" "$R7"
  IfErrors 0 moved
  IntOp $R8 $R8 + 1
  IntCmp $R8 20 failed 0 failed
  Sleep 200
  Goto again
  failed:
  StrCpy $R9 "files"
  moved:
FunctionEnd
Function ${un}undoFile
  Pop $R5
  ${If} ${FileExists} "${WORK}\old\$R5"
    ${If} ${FileExists} "$INSTDIR\$R5"
      StrCpy $R6 "$INSTDIR\$R5"
      StrCpy $R7 "${WORK}\new\$R5"
      Call ${un}moveFile
    ${EndIf}
    StrCpy $R6 "${WORK}\old\$R5"
    StrCpy $R7 "$INSTDIR\$R5"
    Call ${un}moveFile
  ${ElseIf} ${FileExists} "$INSTDIR\$R5"
  ${AndIfNot} ${FileExists} "${WORK}\new\$R5"
    ; The old version did not have this file.
    StrCpy $R6 "$INSTDIR\$R5"
    StrCpy $R7 "${WORK}\new\$R5"
    Call ${un}moveFile
  ${EndIf}
FunctionEnd
Function ${un}undoSwap
  StrCpy $R9 ""
  ${If} ${FileExists} "${WORK}\journal"
    !insertmacro SugarFiles ${un}UndoFile
    ${If} $R9 == ""
      !insertmacro SugarFoldersUp RemoveDir
      Delete "${WORK}\journal"
    ${EndIf}
  ${EndIf}
FunctionEnd
; Never while the journal exists, because the old files are still in there.
Function ${un}clearWork
  ${IfNot} ${FileExists} "${WORK}\journal"
    DeleteRegValue HKCU "${RUNONCE}" "SugarRepair"
    RMDir /r "${WORK}"
  ${EndIf}
FunctionEnd
; Setup, repair and removal must not work on the same files at once. $R0 is
; the number of seconds to wait for the other one.
Function ${un}onlyOne
  again:
  System::Call 'kernel32::CreateMutex(p 0, i 0, t "SugarSetup") p .r1 ?e'
  Pop $R1
  StrCmp $R1 183 0 free
  System::Call 'kernel32::CloseHandle(p r1)'
  IntCmp $R0 0 busy busy
  IntOp $R0 $R0 - 1
  Sleep 1000
  Goto again
  busy:
  MessageBox MB_OK|MB_ICONEXCLAMATION "Sugar setup is already running." /SD IDOK
  SetErrorLevel 4
  Quit
  free:
FunctionEnd
; Windows cannot replace a program that is running. $R0 is "0" when it is free.
!ifdef PATIENCE
!undef PATIENCE
!endif
; Setup often starts while Sugar is still closing. Removal does not.
!if "${un}" == ""
!define PATIENCE 30
!else
!define PATIENCE 3
!endif
Function ${un}waitClosed
  StrCpy $R1 0
  again:
  ClearErrors
  FileOpen $R2 "$INSTDIR\-Sugar-.exe" a
  ${IfNot} ${Errors}
    FileClose $R2
    StrCpy $R0 "0"
    Return
  ${EndIf}
  IntOp $R1 $R1 + 1
  ${If} $R1 < ${PATIENCE}
    Sleep 500
    Goto again
  ${EndIf}
  StrCpy $R0 "busy"
  MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Sugar is still open. Quit it from its tray icon, then choose Retry." /SD IDCANCEL IDCANCEL giveUp
  StrCpy $R1 0
  Goto again
  giveUp:
FunctionEnd
!macroend
!insertmacro SwapFunctions ""
!insertmacro SwapFunctions "un."

; Windows may write a moved file's contents later than its new name.
Function flushFile
  Pop $R5
  ClearErrors
  FileOpen $R6 "$R5" a
  ${If} ${Errors}
    StrCpy $R9 "files"
  ${Else}
    System::Call 'kernel32::FlushFileBuffers(p R6)'
    FileClose $R6
  ${EndIf}
FunctionEnd
Function swapFile
  Pop $R5
  StrCmp $R9 "" 0 done
  ${If} ${FileExists} "$INSTDIR\$R5"
    StrCpy $R6 "$INSTDIR\$R5"
    StrCpy $R7 "${WORK}\old\$R5"
    Call moveFile
    StrCmp $R9 "" 0 done
  ${EndIf}
  StrCpy $R6 "${WORK}\new\$R5"
  StrCpy $R7 "$INSTDIR\$R5"
  Call moveFile
  done:
FunctionEnd
; The new version must start once with an empty profile. Leaves "0" in $R0.
Function testNew
  InitPluginsDir
  CreateDirectory "$PLUGINSDIR\test"
  ReadEnvStr $R1 TEMP
  ReadEnvStr $R2 TMP
  System::Call 'kernel32::SetEnvironmentVariable(t "TEMP", t "$PLUGINSDIR\test")'
  System::Call 'kernel32::SetEnvironmentVariable(t "TMP", t "$PLUGINSDIR\test")'
  nsExec::Exec /TIMEOUT=120000 '"${WORK}\new\-Sugar-.exe" --self-test'
  Pop $R0
  System::Call 'kernel32::SetEnvironmentVariable(t "TEMP", t R1)'
  System::Call 'kernel32::SetEnvironmentVariable(t "TMP", t R2)'
FunctionEnd
; Keeps the old version and leaves the reason in $R9 for the app.
Function keepOld
  StrCpy $R4 "$R9"
  ${If} $SwapStarted == 1
    Call undoSwap
  ${EndIf}
  SetOutPath "$INSTDIR"
  Call clearWork
  CreateDirectory "${WORK}"
  FileOpen $R2 "${WORK}\failed.txt" w
  FileWrite $R2 "${VERSION} $R4"
  FileClose $R2
FunctionEnd
