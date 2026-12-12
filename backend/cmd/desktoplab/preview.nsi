Unicode true
RequestExecutionLevel user
Name "千寻聚合 MyGo"
OutFile "${STAGE}\${OUTPUT}"
InstallDir "$LOCALAPPDATA\Programs\QianxunJuheMyGo"
Icon "${ROOT}\web\public\qianxun-favicon.ico"
SetCompressor zlib
Page directory
Page instfiles
LoadLanguageFile "${NSISDIR}\Contrib\Language files\SimpChinese.nlf"

Section
    ; A clean installation never overwrites the existing workspace.
    IfFileExists "$INSTDIR\*.*" 0 fresh
        MessageBox MB_ICONSTOP "请选择新的安装目录，千寻聚合不会覆盖现有文件。" /SD IDOK
        SetErrorLevel 2
        Abort
    fresh:
    SetOutPath "$INSTDIR"
    SetOverwrite off
    File "${STAGE}\QianxunMyGo.exe"
    File "${ROOT}\LICENSE"
    File "${ROOT}\NOTICE"
    File "${ROOT}\THIRD_PARTY_NOTICES.md"
    SetOutPath "$INSTDIR\cli"
    File "${STAGE}\cli\qianxuntv.exe"
    SetOutPath "$INSTDIR\plugin-packages"
    File "${STAGE}\plugin-packages\*.beeftv-plugin"
    SetOutPath "$INSTDIR\ui"
    File /r /x welcome /x qianxun-media "${STAGE}\ui\*.*"
    SetOutPath "$INSTDIR\ui\qianxun-media\${MEDIA}"
    File "${STAGE}\ui\qianxun-media\${MEDIA}\ffmpeg-core.js"
    File "${STAGE}\ui\qianxun-media\${MEDIA}\ffmpeg-core.wasm"
    SetOutPath "$INSTDIR\media-runtime"
    File /r "${STAGE}\media-runtime\*.*"
    SetOutPath "$INSTDIR\agent-host"
    File /r "${STAGE}\agent-host\*.*"
    SetOutPath "$INSTDIR"
    IfSilent done
    CreateShortcut "$SMPROGRAMS\千寻聚合 MyGo.lnk" "$INSTDIR\QianxunMyGo.exe"
    done:
SectionEnd
