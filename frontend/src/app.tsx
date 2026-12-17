import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import { MotionConfig, LazyMotion, domAnimation, m, useReducedMotion } from 'motion/react'
import { LoaderCircle, CloudOff } from 'lucide-react'
import { SignIn } from './auth/sign-in'
import { AuthFrame, Intro } from './auth/layout'
import { Button } from './components/ui/button'
import { Notice } from './components/notice'
import { Tools } from './components/tools'
import { flowPath, getSession } from './lib/api'
import { SessionContext } from './lib/session'
import type { Session } from './lib/contracts'

const SignUp = lazy(() =>
  import('./auth/credentials').then((module) => ({ default: module.SignUp })),
)
const EmailSignIn = lazy(() =>
  import('./auth/credentials').then((module) => ({ default: module.EmailSignIn })),
)
const ForgotPassword = lazy(() =>
  import('./auth/password').then((module) => ({ default: module.ForgotPassword })),
)
const ResetPassword = lazy(() =>
  import('./auth/password').then((module) => ({ default: module.ResetPassword })),
)
const VerifyEmail = lazy(() =>
  import('./auth/verify').then((module) => ({ default: module.VerifyEmail })),
)
const TwoStep = lazy(() => import('./auth/verify').then((module) => ({ default: module.TwoStep })))
const AccountPage = lazy(() => import('./account/account'))
const AdminPage = lazy(() => import('./admin/admin'))

const titles: Record<string, string> = {
  '/': 'Sign in',
  '/sign-in': 'Sign in',
  '/sign-in/notes': 'Continue to Notes',
  '/sign-in/email': 'Sign in with email',
  '/sign-up': 'Create your account',
  '/verify-email': 'Check your email',
  '/forgot-password': 'Forgot password',
  '/reset-password': 'Set a new password',
  '/two-step-verification': 'Two-step verification',
  '/dashboard': 'Overview',
  '/security': 'Security',
  '/admin': 'Admin overview',
  '/admin/applications': 'Applications',
  '/admin/applications/new': 'Register application',
  '/admin/users': 'Users',
  '/admin/sessions': 'Active sessions',
  '/admin/activity': 'Activity',
  '/admin/settings': 'Admin settings',
}

function Loading() {
  return (
    <main className="auth-layout" role="status">
      <LoaderCircle size={20} className="animate-spin text-muted-foreground" />
      <span className="sr-only">Loading your session</span>
    </main>
  )
}

function Pages({ session }: { session: Session }) {
  const location = useLocation()
  const reduced = useReducedMotion()
  const signedIn = Boolean(session.user)
  const page = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const app = session.application
    document.title =
      location.pathname === '/sign-in' && typeof app === 'object'
        ? 'Continue to ' + app.name
        : titles[location.pathname] ||
          (location.pathname.startsWith('/admin/') ? 'Administration' : 'Sign in')
    const section = location.hash === '#sessions' ? document.getElementById('sessions') : null
    if (section) {
      section.scrollIntoView({ block: 'center', behavior: reduced ? 'instant' : 'smooth' })
      section.focus({ preventScroll: true })
    } else {
      window.scrollTo(0, 0)
      page.current?.focus({ preventScroll: true })
    }
  }, [location, reduced, session.application])
  return (
    <>
      {!signedIn && (
        <div className="absolute top-[max(12px,env(safe-area-inset-top))] right-[max(14px,env(safe-area-inset-right))] z-10 sm:top-5 sm:right-6">
          <Tools />
        </div>
      )}
      <m.div
        key={location.key + (session.user?.email ?? '')}
        ref={page}
        tabIndex={-1}
        className="outline-none"
        initial={reduced ? false : { opacity: 0, y: 5 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.19, ease: 'easeOut' }}
      >
        <Suspense fallback={<Loading />}>
          <Routes>
            {session.user ? (
              <>
                <Route path="/dashboard" element={<AccountPage user={session.user} />} />
                <Route path="/security" element={<AccountPage user={session.user} security />} />
                <Route path="/admin/*" element={<AdminPage user={session.user} />} />
                <Route path="*" element={<Navigate to="/dashboard" replace />} />
              </>
            ) : (
              <>
                <Route path="/" element={<SignIn />} />
                <Route path="/sign-in" element={<SignIn />} />
                <Route path="/sign-in/notes" element={<SignIn />} />
                <Route path="/sign-in/email" element={<EmailSignIn />} />
                <Route path="/sign-up" element={<SignUp />} />
                <Route path="/verify-email" element={<VerifyEmail />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route path="/two-step-verification" element={<TwoStep />} />
                <Route path="*" element={<Navigate to="/sign-in" replace />} />
              </>
            )}
          </Routes>
        </Suspense>
      </m.div>
    </>
  )
}

export default function App() {
  const [session, setSession] = useState<Session>()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const dismiss = useCallback(() => setNotice(''), [])
  const pending = useRef<Promise<Session> | null>(null)

  const refresh = useCallback(async () => {
    const request = (pending.current ??= getSession())
    try {
      const next = await request
      if (pending.current !== request) return
      if (next.user && next.continueAuthorization && !next.demo) {
        window.location.replace(flowPath('/oauth2/continue'))
        return
      }
      setSession(next)
      setError('')
    } catch (reason) {
      if (pending.current !== request) return
      setError(
        reason instanceof Error ? reason.message : 'Please check your connection and try again.',
      )
    } finally {
      if (pending.current === request) pending.current = null
    }
  }, [])

  useEffect(() => {
    function onVisible() {
      if (!document.hidden) void refresh()
    }
    onVisible()
    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted) void refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('pageshow', onPageShow)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('pageshow', onPageShow)
    }
  }, [refresh])

  if (error)
    return (
      <AuthFrame centered footer={null}>
        <Intro centered icon={CloudOff} title="Can’t connect">
          {error}
        </Intro>
        <Button
          className="mt-6 w-full"
          onClick={() => {
            setError('')
            void refresh()
          }}
        >
          Try again
        </Button>
      </AuthFrame>
    )
  if (!session) return <Loading />
  return (
    <SessionContext.Provider
      value={{
        session,
        update: (next) => {
          pending.current = null
          setSession(next)
        },
        refresh,
        notify: setNotice,
      }}
    >
      <MotionConfig reducedMotion="user">
        <LazyMotion features={domAnimation}>
          <Pages session={session} />
          {notice && <Notice key={notice} message={notice} onDismiss={dismiss} />}
        </LazyMotion>
      </MotionConfig>
    </SessionContext.Provider>
  )
}
