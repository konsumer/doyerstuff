// Prints a fresh VAPID key pair for web push (public key goes to browsers, private stays a secret)
const b64url = (buf) => Buffer.from(buf).toString('base64url')
const { publicKey, privateKey } = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
const raw = await crypto.subtle.exportKey('raw', publicKey)
const jwk = await crypto.subtle.exportKey('jwk', privateKey)
const out = { VAPID_PUBLIC: b64url(raw), VAPID_PRIVATE: jwk.d }
if (process.argv.includes('--dev-vars')) {
  console.log(
    Object.entries(out)
      .map(([k, v]) => `${k}=${v}`)
      .join('\n')
  )
} else {
  console.log(JSON.stringify(out))
}
