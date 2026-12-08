; Noixerus E-post – installationsprogram för Windows (byggs med makensis, ingen Wine behövs)
Unicode true
!include "MUI2.nsh"

!ifndef VERSION
  !define VERSION "0.10.51"
!endif
!ifndef SRC
  !define SRC "..\release\win-unpacked"
!endif
!ifndef OUT
  !define OUT "..\release\Noixerus-E-post-${VERSION}-Windows-installation.exe"
!endif

Name "Noixerus E-post ${VERSION}"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\Noixerus E-post"
InstallDirRegKey HKCU "Software\Noixerus E-post" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
BrandingText "Noixerus E-post ${VERSION}"

!define MUI_ICON "..\assets\icon.ico"
!define MUI_UNICON "..\assets\icon.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\Noixerus E-post.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Starta Noixerus E-post"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Swedish"

VIProductVersion "0.10.51.0"
VIAddVersionKey /LANG=${LANG_SWEDISH} "ProductName" "Noixerus E-post"
VIAddVersionKey /LANG=${LANG_SWEDISH} "FileDescription" "Installation av Noixerus E-post"
VIAddVersionKey /LANG=${LANG_SWEDISH} "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=${LANG_SWEDISH} "ProductVersion" "${VERSION}"
VIAddVersionKey /LANG=${LANG_SWEDISH} "CompanyName" "Noixerus"
VIAddVersionKey /LANG=${LANG_SWEDISH} "LegalCopyright" "Noixerus"

Section "Noixerus E-post" SecMain
  ; stäng programmet om det körs
  nsExec::Exec 'taskkill /IM "Noixerus E-post.exe" /F'
  SetOutPath "$INSTDIR"
  File /r "${SRC}\*.*"
  WriteUninstaller "$INSTDIR\Avinstallera Noixerus E-post.exe"
  CreateShortCut "$SMPROGRAMS\Noixerus E-post.lnk" "$INSTDIR\Noixerus E-post.exe" "" "$INSTDIR\Noixerus E-post.exe" 0
  CreateShortCut "$DESKTOP\Noixerus E-post.lnk" "$INSTDIR\Noixerus E-post.exe" "" "$INSTDIR\Noixerus E-post.exe" 0
  WriteRegStr HKCU "Software\Noixerus E-post" "InstallDir" "$INSTDIR"
  !define UNKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\NoixerusEpost"
  WriteRegStr HKCU "${UNKEY}" "DisplayName" "Noixerus E-post"
  WriteRegStr HKCU "${UNKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNKEY}" "Publisher" "Noixerus"
  WriteRegStr HKCU "${UNKEY}" "DisplayIcon" "$INSTDIR\Noixerus E-post.exe"
  WriteRegStr HKCU "${UNKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNKEY}" "UninstallString" '"$INSTDIR\Avinstallera Noixerus E-post.exe"'
  WriteRegDWORD HKCU "${UNKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNKEY}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  nsExec::Exec 'taskkill /IM "Noixerus E-post.exe" /F'
  Delete "$SMPROGRAMS\Noixerus E-post.lnk"
  Delete "$DESKTOP\Noixerus E-post.lnk"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\NoixerusEpost"
  DeleteRegKey HKCU "Software\Noixerus E-post"
SectionEnd
