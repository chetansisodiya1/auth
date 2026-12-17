import type { IncomingMessage } from 'node:http'
import { ZodError } from 'zod'
import type { Connect, Plugin } from 'vite'
import { DemoStore, DemoError } from './store.ts'

const loopback = new Set(['::1', '127.0.0.1', '::ffff:127.0.0.1'])

async function readBody(request: IncomingMessage) {
  if (!request.headers['content-type']?.startsWith('application/json'))
    throw new DemoError('Expected JSON.', 415)
  let body = ''
  request.setEncoding('utf8')
  for await (const chunk of request) {
    body += chunk
    if (body.length > 220000) throw new DemoError('Request too large.', 413)
  }
  try {
    return JSON.parse(body) as unknown
  } catch {
    throw new DemoError('Invalid JSON.')
  }
}

function middleware(): Connect.NextHandleFunction {
  const store = new DemoStore()
  return async (req, res, next) => {
    const path = req.url?.split('?')[0]
    if (!path?.startsWith('/api/')) return next()
    res.setHeader('Content-Type', 'application/json')
    res.setHeader('Cache-Control', 'no-store')
    try {
      if (!loopback.has(req.socket.remoteAddress ?? ''))
        throw new DemoError('The demo is only available on this computer.', 403)
      const id = req.headers.cookie?.match(/(?:^|;\s*)chetqn_demo=([a-f0-9]{48})(?:;|$)/)?.[1]
      if (req.method === 'GET' && path === '/api/session') {
        const { key, session } = store.session(id)
        if (id !== key)
          res.setHeader('Set-Cookie', 'chetqn_demo=' + key + '; HttpOnly; SameSite=Lax; Path=/api')
        res.end(JSON.stringify(session))
        return
      }
      if (req.method !== 'POST') throw new DemoError('Unknown action.', 404)
      const data = store.post(
        id ?? '',
        String(req.headers['x-csrf-token'] ?? ''),
        req.headers['user-agent'] ?? '',
        path.slice(4),
        await readBody(req),
      )
      res.end(JSON.stringify(data))
    } catch (error) {
      const failure =
        error instanceof DemoError
          ? error
          : error instanceof ZodError
            ? new DemoError(error.issues[0].message)
            : new DemoError('Could not process this demo request.', 500)
      res.statusCode = failure.status
      res.end(JSON.stringify({ message: failure.message }))
    }
  }
}

export function demoPlugin(): Plugin {
  return {
    name: 'local-auth-fixtures',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(middleware())
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware())
    },
  }
}
