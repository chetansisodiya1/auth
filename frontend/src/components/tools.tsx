import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { Moon, Sun, ArrowRight } from 'lucide-react'
import { useSession } from '@/lib/session'
import { Dialog } from './ui/dialog'
import { Button } from './ui/button'

function getTheme() {
  return (
    document.documentElement.dataset.theme ??
    (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
  )
}

export function Tools() {
  const [theme, setTheme] = useState(getTheme)
  const [showDemo, setShowDemo] = useState(false)
  const {
    session: { demo, user },
    authPath,
    isNotes,
  } = useSession()
  const navigate = useNavigate()
  const next = theme === 'dark' ? 'light' : 'dark'
  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: dark)')
    const update = () => setTheme(getTheme())
    function onStorage(event: StorageEvent) {
      if (event.key !== 'chetqn.theme') return
      if (event.newValue === 'dark' || event.newValue === 'light')
        document.documentElement.dataset.theme = event.newValue
      else delete document.documentElement.dataset.theme
      update()
    }
    media.addEventListener('change', update)
    window.addEventListener('storage', onStorage)
    return () => {
      media.removeEventListener('change', update)
      window.removeEventListener('storage', onStorage)
    }
  }, [])
  function toggle() {
    document.documentElement.dataset.theme = next
    setTheme(next)
    try {
      localStorage.setItem('chetqn.theme', next)
    } catch {
      /* Theme still works for this page. */
    }
  }
  return (
    <div className="tools flex items-center gap-1 text-muted-foreground">
      {demo && (
        <button
          type="button"
          className="inline-link h-9 px-2 text-[12.5px]"
          onClick={() => setShowDemo(true)}
        >
          Demo
        </button>
      )}
      <button
        type="button"
        className="theme-switch"
        aria-label={'Switch to ' + next + ' mode'}
        title={'Switch to ' + next + ' mode'}
        onClick={toggle}
      >
        <span className={theme === 'light' ? 'selected' : undefined}>
          <Sun size={16} strokeWidth={1.8} />
        </span>
        <span className={theme === 'dark' ? 'selected' : undefined}>
          <Moon size={16} strokeWidth={1.8} />
        </span>
      </button>
      {demo && showDemo && (
        <Dialog
          onClose={() => setShowDemo(false)}
          title="Local demo"
          description="Use test details only. Accounts reset when the local server restarts. Google, GitHub and email delivery are simulated."
        >
          {!user && (
            <>
              <div className="mt-5 rounded-[11px] border bg-field p-4 text-[14px] text-foreground">
                <p>{demo.email}</p>
                <p className="mt-1 text-muted-foreground">
                  {demo.password ?? 'Use the password you set, or reset it by email.'}
                </p>
              </div>
              <Button
                type="button"
                className="mt-5 w-full"
                onClick={() => {
                  setShowDemo(false)
                  navigate(authPath('/sign-in/email'), { state: { demo: true } })
                }}
              >
                Use demo account
              </Button>
              <button
                type="button"
                className="inline-link mx-auto mt-5 flex items-center gap-2 text-sm text-foreground"
                onClick={() => {
                  setShowDemo(false)
                  navigate(isNotes ? '/sign-in' : '/sign-in/notes')
                }}
              >
                {isNotes ? 'Show regular sign-in' : 'Try Notes sign-in'} <ArrowRight size={15} />
              </button>
            </>
          )}
          {user && (
            <Button className="mt-5 w-full" onClick={() => setShowDemo(false)}>
              Got it
            </Button>
          )}
        </Dialog>
      )}
    </div>
  )
}
