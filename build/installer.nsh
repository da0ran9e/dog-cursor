; "Open at login" is a registry value the app writes itself, so the uninstaller has to clear it.
; Versions before 1.0.0 also left a copy of their installer in dog-cursor-updater. Nothing uses it.
!macro customInstall
  RMDir /r "$LOCALAPPDATA\dog-cursor-updater"
!macroend
!macro customUnInstall
  ${ifNot} ${isUpdated}
    RMDir /r "$LOCALAPPDATA\dog-cursor-updater"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "electron.app.Dog Cursor"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "electron.app.Dog Cursor"
  ${endIf}
!macroend
