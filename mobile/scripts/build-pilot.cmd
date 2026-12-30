@echo off
rem Builds the pilot app with its code inside, so it opens without Metro.
rem It still needs the server: run adb reverse tcp:3000 tcp:3000 over USB.
rem Signed with the debug key. Not for Google Play.
setlocal
cd /d "%~dp0.." || exit /b 1
if not exist android\gradlew.bat (
  echo Run scripts\build-emulator.cmd once first. It creates the android folder.
  exit /b 1
)
set "NODE_ENV=production"
set "EXPO_NO_DOTENV=1"
if "%COMPANION_API_ORIGIN%"=="" set "COMPANION_API_ORIGIN=http://127.0.0.1:3000"
set "EXPO_PUBLIC_API_BASE_URL=%COMPANION_API_ORIGIN%"
set "ABI=arm64-v8a"
if /i "%~1"=="all" set "ABI=arm64-v8a,x86_64"
if not exist .expo\native mkdir .expo\native
subst R: "%CD%\.expo\native" || (
  echo Cannot reserve R: for the native build. Check that R: is unused.
  exit /b 1
)
cd android
call ".\gradlew.bat" :app:assembleRelease -PreactNativeArchitectures=%ABI% --max-workers=2 --no-daemon -I ../scripts/short-paths.gradle -I ../scripts/pilot-release.gradle
set "result=%errorlevel%"
subst R: /D
exit /b %result%
