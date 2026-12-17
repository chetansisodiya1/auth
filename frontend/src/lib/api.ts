import type { PostEndpoints, Session } from './contracts'

// The opaque handle is scoped to this tab's URL and bound to the HttpOnly session on the server.
export function currentFlow() {
  const value = new URLSearchParams(window.location.search).get('flow')
  return value && /^[A-Za-z0-9_-]{43}$/.test(value) ? value : null
}

export function flowPath(path: string) {
  const handle = currentFlow()
  return handle ? path + '?flow=' + handle : path
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request<T>(path: string, options: RequestInit): Promise<T> {
  let response: Response
  try {
    const headers = new Headers(options.headers)
    const handle = currentFlow()
    if (handle) headers.set('X-Auth-Flow', handle)
    response = await fetch('/api' + path, {
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
      ...options,
      headers,
    })
  } catch {
    throw new ApiError(0, 'Couldn’t reach the server. Check your connection and try again.')
  }
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) {
    const message =
      response.status < 500 && typeof data?.message === 'string'
        ? data.message
        : 'The sign-in service is unavailable. Please try again.'
    throw new ApiError(response.status, message)
  }
  return data
}

export async function getSession() {
  const session = await request<Session>('/session', { headers: { Accept: 'application/json' } })
  if (!session.csrfToken || !('user' in session) || !('challenge' in session)) {
    throw new ApiError(502, 'There was a problem loading your session. Please try again.')
  }
  return session
}

export function post<Path extends keyof PostEndpoints>(
  path: Path,
  body: PostEndpoints[Path]['body'],
  csrfToken: string,
) {
  return request<PostEndpoints[Path]['result']>(path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-CSRF-TOKEN': csrfToken,
    },
    body: JSON.stringify(body),
  })
}

export function readAdmin<T>(path: string, signal: AbortSignal) {
  return request<T>('/admin/' + path, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
    headers: { Accept: 'application/json' },
  })
}
