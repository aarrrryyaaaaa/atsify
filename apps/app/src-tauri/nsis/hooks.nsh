!macro NSIS_HOOK_POSTINSTALL
  WriteRegStr HKCU "Software\Classes\*\shell\AtsifyOpen" "" "Buka dengan Atsify"
  WriteRegStr HKCU "Software\Classes\*\shell\AtsifyOpen" "Icon" "$INSTDIR\${MAINBINARYNAME}.exe,0"
  WriteRegStr HKCU "Software\Classes\*\shell\AtsifyOpen\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" --mode=open "%1"'

  WriteRegStr HKCU "Software\Classes\*\shell\AtsifyESign" "" "Atsify — E-Sign"
  WriteRegStr HKCU "Software\Classes\*\shell\AtsifyESign" "Icon" "$INSTDIR\${MAINBINARYNAME}.exe,0"
  WriteRegStr HKCU "Software\Classes\*\shell\AtsifyESign\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" --mode=esign "%1"'

  WriteRegStr HKCU "Software\Classes\*\shell\AtsifyConvert" "" "Atsify — Convert File"
  WriteRegStr HKCU "Software\Classes\*\shell\AtsifyConvert" "Icon" "$INSTDIR\${MAINBINARYNAME}.exe,0"
  WriteRegStr HKCU "Software\Classes\*\shell\AtsifyConvert\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" --mode=convert "%1"'
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  DeleteRegKey HKCU "Software\Classes\*\shell\AtsifyOpen"
  DeleteRegKey HKCU "Software\Classes\*\shell\AtsifyESign"
  DeleteRegKey HKCU "Software\Classes\*\shell\AtsifyConvert"
!macroend
