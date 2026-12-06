// Cloudflare setup + deploy in one go. Every step checks first, so this is safe to run on every deploy:
// creates the D1 database and R2 bucket if missing, makes VAPID keys once (shared with local dev via api/.dev.vars), runs migrations, builds the web app, deploys.
import { execSync, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline/promises'

const api = new URL('../api/', import.meta.url).pathname
const app = new URL('../app/', import.meta.url).pathname
const cfgPath = api + 'wrangler.jsonc'
const DB = 'doyer'
const BUCKET = 'doyer-proofs'

// CI=true keeps wrangler from stopping to ask questions while we capture its output
const quiet = { ...process.env, CI: 'true' }
const sh = (cmd, cwd = api) => execSync(cmd, { cwd, env: quiet, stdio: ['ignore', 'pipe', 'pipe'] }).toString()
const run = (cmd, cwd = api) => execSync(cmd, { cwd, stdio: 'inherit' })
const step = (s) => console.log(`\n🐤 ${s}`)
const errText = (e) => `${e.stdout ?? ''}${e.stderr ?? ''}${e.message ?? ''}`

function devKeys() {
  const path = api + '.dev.vars'
  const vars = existsSync(path)
    ? Object.fromEntries(
        readFileSync(path, 'utf8')
          .split('\n')
          .map((l) => l.match(/^(\w+)=(.*)$/)?.slice(1))
          .filter(Boolean)
      )
    : {}
  if (vars.VAPID_PUBLIC && vars.VAPID_PRIVATE) return { VAPID_PUBLIC: vars.VAPID_PUBLIC, VAPID_PRIVATE: vars.VAPID_PRIVATE }
  const keys = JSON.parse(sh('node scripts/vapid.mjs'))
  writeFileSync(
    path,
    Object.entries(keys)
      .map(([k, v]) => `${k}=${v}`)
      .join('\n') + '\n'
  )
  console.log('   made new keys (saved in api/.dev.vars, keep that file)')
  return keys
}

function putKeys(keys) {
  for (const [k, v] of Object.entries(keys)) {
    const r = spawnSync('npx', ['wrangler', 'secret', 'put', k], { cwd: api, input: v, env: quiet, stdio: ['pipe', 'inherit', 'inherit'] })
    if (r.status !== 0) process.exit(r.status ?? 1)
  }
}

step('Checking you are logged in to Cloudflare')
try {
  sh('npx wrangler whoami')
} catch {
  run('npx wrangler login')
}

let cfg = readFileSync(cfgPath, 'utf8')
const idMatch = cfg.match(/"database_id":\s*"([^"]*)"/)

step('Database (D1)')
if (!idMatch || !/^[0-9a-f-]{36}$/i.test(idMatch[1])) {
  const findId = () => JSON.parse(sh('npx wrangler d1 list --json')).find((d) => d.name === DB)?.uuid
  let id = findId()
  if (!id) {
    sh(`npx wrangler d1 create ${DB}`)
    id = findId()
    console.log('   created', id)
  } else console.log('   found existing', id)
  if (!id) throw new Error(`Could not create or find the "${DB}" D1 database`)
  cfg = cfg.replace(/"database_id":\s*"[^"]*"/, `"database_id": "${id}"`)
  writeFileSync(cfgPath, cfg)
} else console.log('   ok', idMatch[1])

step('Proof storage (R2)')
try {
  sh(`npx wrangler r2 bucket create ${BUCKET}`)
  console.log('   created', BUCKET)
} catch (e) {
  const msg = errText(e)
  if (!/already exists/i.test(msg)) {
    console.error(msg)
    console.error('   ⚠️  Could not create the bucket. Is R2 enabled on your account? (Cloudflare dashboard → R2)')
    process.exit(1)
  }
  console.log('   ok')
}

step('Push notification keys')
// api/.dev.vars holds the one keypair. Dev and prod must share it, since they share the database
// (a subscription made in dev gets its nags from prod's cron, and the other way round).
const keys = devKeys()
const secrets = (() => {
  try {
    return JSON.parse(sh('npx wrangler secret list --format json')).map((s) => s.name)
  } catch {
    return [] // worker not deployed yet
  }
})()
let syncKeys = !secrets.includes('VAPID_PRIVATE')
if (syncKeys) {
  putKeys(keys)
  if (cfg.includes('mailto:admin@example.com') && process.stdin.isTTY) {
    const rl = createInterface({ input: process.stdin, output: process.stdout })
    const email = (await rl.question('   Contact email for push services (optional, press enter to skip): ')).trim()
    rl.close()
    if (email) writeFileSync(cfgPath, (cfg = cfg.replace('mailto:admin@example.com', `mailto:${email}`)))
  }
} else console.log('   ok')

step('Database tables')
run(`npx wrangler d1 migrations apply ${DB} --remote`)

step('Building the web app')
run('npx expo export -p web', app)

step('Deploying')
const out = execSync('npx wrangler deploy', { cwd: api, env: process.env, stdio: ['inherit', 'pipe', 'inherit'] }).toString()
process.stdout.write(out)

// prod may still have keys from before they were shared with dev: if so, switch it to the shared pair
const url = out.match(/https:\/\/[^\s]+\.workers\.dev/)?.[0]
// the native app talks to this server (web just uses its own origin)
if (url) writeFileSync(app + '.env', `# Public settings only: EXPO_PUBLIC_* values are baked into the app and visible to anyone.\n# Never put secrets here (use EAS secrets or GitHub secrets).\nEXPO_PUBLIC_API_URL=${url}\n`)
if (url && !syncKeys) {
  const live = await fetch(url + '/api/config')
    .then((r) => r.json())
    .catch(() => null)
  if (live && live.vapidPublicKey !== keys.VAPID_PUBLIC) {
    step('Syncing push keys with local dev')
    putKeys(keys)
    console.log('   Reminders turned on before this need to be turned on again (the app does it automatically next time it opens).')
  }
}
console.log('\n✨ Done! Open the URL above. On a phone, use "Add to Home Screen" to get reminders.')
