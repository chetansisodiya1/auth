// Two loopback-only relying parties for exercising real browser redirects and server-side OIDC.
// The login service runs on localhost. Example clients use 127.0.0.1 so its cookie stays at the issuer.
import { createServer } from 'node:http'
import { createHash, randomBytes } from 'node:crypto'
import { createRemoteJWKSet, jwtVerify } from 'jose'

const issuer = 'http://localhost:5173'
const discovery = await fetch(issuer + '/.well-known/openid-configuration', { redirect: 'error' })
const metadata = await discovery.json()
if (metadata.issuer !== issuer) throw new Error('Unexpected issuer')
for (const field of ['jwks_uri', 'authorization_endpoint', 'token_endpoint', 'userinfo_endpoint']) {
  if (new URL(metadata[field]).origin !== issuer) throw new Error('Unexpected OIDC endpoint')
}
const keys = createRemoteJWKSet(new URL(metadata.jwks_uri))
const random = () => randomBytes(32).toString('base64url')
const escape = (text) => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const redirect = (res, location) => res.writeHead(303, { Location: location }).end()

function start(slug, name, port, clientId, secret, other, otherPort) {
  if (!clientId || !secret) throw new Error('Missing ' + name + ' client ID or secret')
  const origin = 'http://127.0.0.1:' + port
  const callback = origin + '/callback'
  const cookieName = 'chetqn_' + slug
  const sessions = new Map()
  const pending = new Map()
  const cookie = (value, age) => cookieName + '=' + value + '; HttpOnly; Path=/; SameSite=Lax; Max-Age=' + age
  const sweep = () => {
    for (const map of [sessions, pending]) {
      for (const [key, value] of map) if (value.expires <= Date.now()) map.delete(key)
    }
  }
  setInterval(sweep, 60_000).unref()

  createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
    try {
      if (req.headers.host !== '127.0.0.1:' + port) return res.writeHead(400).end()
      const url = new URL(req.url, origin)
      if (url.origin !== origin) return res.writeHead(400).end()
      const sid = req.headers.cookie?.split('; ').find(c => c.startsWith(cookieName + '='))?.slice(cookieName.length + 1)
      sweep()
      if (req.method === 'GET' && url.pathname === '/login') {
        const state = random()
        const verifier = random()
        const nonce = random()
        const handle = random()
        if (pending.size >= 512) return res.writeHead(429).end()
        pending.set(handle, { state, nonce, verifier, expires: Date.now() + 600_000 })
        res.setHeader('Set-Cookie', cookie(handle, 600))
        const authorization = new URL(metadata.authorization_endpoint)
        authorization.search = new URLSearchParams({
          response_type: 'code', client_id: clientId, redirect_uri: callback, scope: 'openid profile email',
          state, nonce, code_challenge_method: 'S256',
          code_challenge: createHash('sha256').update(verifier).digest('base64url'),
        })
        return redirect(res, authorization.href)
      }
      if (req.method === 'GET' && url.pathname === '/callback') {
        const attempt = pending.get(sid)
        const fields = url.searchParams
        if (!attempt || fields.getAll('state').length !== 1 || fields.get('state') !== attempt.state ||
            fields.getAll('code').length !== 1 || !fields.get('code') || fields.has('error')) {
          return res.writeHead(400).end('Sign-in expired or cancelled. Start again.')
        }
        pending.delete(sid)
        const grant = await fetch(metadata.token_endpoint, {
          method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
          headers: { Authorization: 'Basic ' + Buffer.from(clientId + ':' + secret).toString('base64') },
          body: new URLSearchParams({ grant_type: 'authorization_code', code: fields.get('code'),
            code_verifier: attempt.verifier, redirect_uri: callback }),
        })
        if (!grant.ok) throw new Error('Exchange failed')
        const tokens = await grant.json()
        const { payload } = await jwtVerify(tokens.id_token, keys, {
          issuer, audience: clientId, algorithms: ['ES256'], requiredClaims: ['exp', 'iat', 'sub', 'nonce'],
        })
        if (payload.nonce !== attempt.nonce || payload.azp !== clientId) throw new Error('Unexpected identity')
        const response = await fetch(metadata.userinfo_endpoint, {
          headers: { Authorization: 'Bearer ' + tokens.access_token },
          signal: AbortSignal.timeout(8000), redirect: 'error',
        })
        if (!response.ok) throw new Error('UserInfo failed')
        const profile = await response.json()
        if (profile.sub !== payload.sub || !profile.email_verified) throw new Error('Wrong subject')
        const handle = random()
        sessions.set(handle, { name: profile.name, email: profile.email,
          subject: payload.sub, issuer: payload.iss, expires: Date.now() + 900_000 })
        res.setHeader('Set-Cookie', cookie(handle, 900))
        return redirect(res, '/')
      }
      if (req.method === 'POST' && url.pathname === '/logout' && req.headers.origin === origin) {
        sessions.delete(sid)
        res.setHeader('Set-Cookie', cookie('', 0))
        return redirect(res, '/')
      }
      if (req.method !== 'GET' || url.pathname !== '/') return res.writeHead(404).end()
      const user = sessions.get(sid)
      const main = user
        ? '<p>Signed in as <strong>' + escape(user.name) + '</strong><br>' + escape(user.email) +
          '</p><a class="primary" href="http://127.0.0.1:' + otherPort + '/login">Open ' + other +
          '</a><form action="/logout" method="post"><button>Sign out of ' + name + '</button></form>'
        : '<p>Use your Chetqn account to continue.</p><a class="primary" href="/login">Sign in with Chetqn</a>'
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      res.end(`<!doctype html>
<html lang="en"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${name}</title>
<style>
:root{color-scheme:light dark;font:16px system-ui;--ink:light-dark(#18181b,#fafafa);--bg:light-dark(#fafafa,#111113);--panel:light-dark(white,#18181b)}
body{display:grid;place-items:center;margin:0;min-height:100dvh;color:var(--ink);background:var(--bg)}
main{background:var(--panel);padding:36px 30px;text-align:center;border:1px solid #80808042;border-radius:22px;max-width:min(330px,75vw);width:100%;box-shadow:0 6px 28px #00000008}
small{font-weight:500;opacity:.7}h1{letter-spacing:-.05em;margin:10px auto;font-size:34px}
p{line-height:1.6;overflow-wrap:anywhere;margin:0 0 24px;font-size:15px}a,button{font:500 15px system-ui;cursor:pointer}
.primary{display:block;background:var(--ink);color:var(--bg);padding:13px;border-radius:11px;text-decoration:none}
button{color:inherit;background:none;border:none;margin-top:18px}button:hover{text-decoration:underline}
</style><main><small>@chetqn / Local SSO example</small><h1>${name}</h1>${main}</main></html>`)
    } catch (error) {
      console.error(name, 'sign-in failed', error.name)
      if (!res.headersSent) res.writeHead(400)
      res.end('Could not verify sign-in. Return to the app and try again.')
    }
  }).listen(port, '127.0.0.1', () => console.log(name, origin))
}

start('notes', 'Notes', 9101, process.env.NOTES_CLIENT_ID, process.env.NOTES_SECRET, 'Links', 9102)
start('links', 'Links', 9102, process.env.LINKS_CLIENT_ID, process.env.LINKS_SECRET, 'Notes', 9101)
