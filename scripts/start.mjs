// Local dev against the real Cloudflare database + bucket (see "remote": true in api/wrangler.jsonc),
// so you see the same users, goals and buddies as the deployed app.
import { execSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'

const api = new URL('../api/', import.meta.url).pathname
const app = new URL('../app/', import.meta.url).pathname
const run = (cmd, cwd) => execSync(cmd, { cwd, stdio: 'inherit' })

const cfg = readFileSync(api + 'wrangler.jsonc', 'utf8')
if (!/"database_id":\s*"[0-9a-f-]{36}"/i.test(cfg) || !existsSync(api + '.dev.vars')) {
  console.log('🐤 First time? Setting up Cloudflare (this also deploys).')
  run('node scripts/setup.mjs', new URL('..', import.meta.url).pathname)
}

run('npx wrangler d1 migrations apply doyer --remote', api)
run('npx expo export -p web', app)
run('npx wrangler dev --test-scheduled', api)
