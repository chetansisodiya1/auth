import { createContext, useContext } from 'react'
import { useLocation, useNavigate } from 'react-router'
import type { Session, PostEndpoints } from './contracts'
import { flowPath, post } from './api'

type SessionState = {
  session: Session
  update: (session: Session) => void
  notify: (message: string) => void
  refresh: () => Promise<void>
}
export const SessionContext = createContext<SessionState | null>(null)

export function destination(session: Session) {
  if (session.user) return '/dashboard'
  if (session.challenge?.step === 'email') return '/verify-email'
  if (session.challenge?.step === 'two-factor') return '/two-step-verification'
  return '/sign-in'
}

export function useSession() {
  const state = useContext(SessionContext)
  const { search, pathname } = useLocation()
  const navigate = useNavigate()
  if (!state) throw new Error('Missing session context')
  const { session, update, notify } = state
  const isNotes =
    session.application === 'notes' ||
    Boolean(
      session.demo &&
      (pathname === '/sign-in/notes' || new URLSearchParams(search).get('app') === 'notes'),
    )
  const application =
    typeof session.application === 'object'
      ? session.application
      : isNotes
        ? { id: 'notes', name: 'Notes', icon: 'notes' as const, logo: undefined }
        : undefined
  const authPath = (path: string) =>
    session.demo && isNotes ? path + '?app=notes' : flowPath(path)
  function finish(next: Session, message?: string) {
    if (next.continueAuthorization && next.user && !next.demo) {
      window.location.assign(flowPath('/oauth2/continue'))
      return
    }
    update(next)
    if (message) notify(message)
    else if (isNotes && next.user && next.demo) notify('Signed in to Notes in demo mode.')
    const path = destination(next)
    navigate(next.user ? path : authPath(path), { replace: true })
  }
  function send<Path extends keyof PostEndpoints>(path: Path, body: PostEndpoints[Path]['body']) {
    return post(path, body, session.csrfToken)
  }
  return { ...state, send, finish, application, isNotes, authPath }
}
