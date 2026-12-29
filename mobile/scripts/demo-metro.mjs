import { spawn } from 'node:child_process'

// Do not import the pilot's public settings into the separate demo bundle.
const env = { ...process.env }
for (const key of Object.keys(env)) {
  if (key.startsWith('EXPO_PUBLIC_') || key === 'COMPANION_DEMO_ADMIN_PASSWORD') delete env[key]
}
const metro = spawn(process.execPath, [
  '--dns-result-order=ipv4first', 'node_modules/expo/bin/cli', 'start',
  '--localhost', '--port', '8091', '--max-workers', '1',
], {
  stdio: 'inherit',
  env: { ...env, EXPO_OFFLINE: '1', EXPO_NO_DOTENV: '1', EXPO_PUBLIC_API_BASE_URL: 'http://127.0.0.1:3011' },
})
metro.on('exit', code => { process.exitCode = code ?? 1 })
