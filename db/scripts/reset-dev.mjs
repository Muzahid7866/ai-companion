// Deletes ALL data in a local development or test database, then migrates it again.
// Pass --seed to load the fictional users afterwards.
import { readFile } from 'node:fs/promises'
import { run } from './connection.mjs'
import { migrate } from './migrate.mjs'

const LOCAL_HOSTS = ['127.0.0.1', 'localhost', '::1']

function assertDisposable(client) {
  const local = LOCAL_HOSTS.includes(client.host)
  const disposable = /_(dev|test)$/.test(client.database)
  if (!local || !disposable || process.env.NODE_ENV === 'production')
    throw new Error('reset-dev only runs on a loopback database named *_dev or *_test')
}

async function reset(client) {
  await client.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public')
  await migrate(client)
  if (process.argv.includes('--seed')) {
    await client.query(await readFile(new URL('../seeds/dev_seed.sql', import.meta.url), 'utf8'))
    console.info('Loaded dev_seed.sql')
  }
}

await run(reset, assertDisposable)
