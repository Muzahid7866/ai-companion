@echo off
setlocal
cd /d "%~dp0.." || exit /b 1
if not exist node_modules\expo\bin\cli (
  echo Run npm ci first.
  exit /b 1
)
set "NODE_ENV=development"
set "EXPO_NO_DOTENV=1"
set "EXPO_PUBLIC_API_BASE_URL=http://10.0.2.2:3001"
set "ABI=x86_64"
set "PORT=8081"
set "DEMO_FLAG="
if /i "%~1"=="demo" (
  set "ABI=arm64-v8a"
  if /i "%~2"=="emulator" set "ABI=x86_64"
  set "PORT=8091"
  set "EXPO_PUBLIC_API_BASE_URL=http://127.0.0.1:3011"
  set "DEMO_FLAG=-PcompanionIsolatedDemo=true"
)
if /i "%~1"=="phone" (
  set "ABI=arm64-v8a"
  set "PORT=8082"
  set "EXPO_PUBLIC_API_BASE_URL=http://127.0.0.1:3001"
)
if not exist android\gradlew.bat (
  node node_modules\expo\bin\cli prebuild --platform android --no-install || exit /b 1
)
rem Keep CMake object paths short for the Windows NDK's Ninja.
if not exist .expo\native mkdir .expo\native
subst R: "%CD%\.expo\native" || (
  echo Cannot reserve R: for the native build. Check that R: is unused.
  exit /b 1
)
cd android
call ".\gradlew.bat" :app:assembleDebug -PreactNativeArchitectures=%ABI% -PreactNativeDevServerPort=%PORT% %DEMO_FLAG% --max-workers=2 --no-daemon -I ../scripts/short-paths.gradle
set "result=%errorlevel%"
subst R: /D
exit /b %result%
