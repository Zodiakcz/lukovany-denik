import { useEffect, useState } from 'react'

// Android / Chromium fires `beforeinstallprompt` when the app is installable; we keep the event
// and offer our own button. iOS Safari has no such event, so there we show the manual
// "Sdílet → Přidat na plochu" hint. A dismissal is remembered for 30 days on this device.

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const KEY = 'denik_install_dismissed'
const DAYS = 30

const dismissedRecently = () => {
  try {
    return Date.now() - Number(localStorage.getItem(KEY) ?? 0) < DAYS * 86_400_000
  } catch {
    return false
  }
}

const remember = () => {
  try {
    localStorage.setItem(KEY, String(Date.now()))
  } catch {
    // private mode: the banner just comes back next time
  }
}

export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true

export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent)

export function InstallPrompt() {
  const [event, setEvent] = useState<BeforeInstallPromptEvent | null>(null)
  const [ios, setIos] = useState(false)
  const [hidden, setHidden] = useState(() => isStandalone() || dismissedRecently())

  useEffect(() => {
    if (hidden) return
    const onPrompt = (e: Event) => {
      e.preventDefault()
      setEvent(e as BeforeInstallPromptEvent)
    }
    const onInstalled = () => setHidden(true)
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    if (isIos()) setIos(true)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [hidden])

  if (hidden || (!event && !ios)) return null

  const close = () => {
    remember()
    setHidden(true)
  }

  const install = async () => {
    if (!event) return
    await event.prompt()
    const { outcome } = await event.userChoice
    if (outcome === 'accepted') setHidden(true)
    else close()
  }

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-50 p-3 sm:bottom-4 sm:left-auto sm:right-4 sm:max-w-sm sm:p-0"
      role="dialog"
      aria-label="Přidat aplikaci do telefonu"
    >
      <div className="card flex items-start gap-3 p-4 shadow-lg">
        <img src="/znak.png" alt="" className="h-12 w-auto shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="font-serif text-lg font-bold">Deník do telefonu</div>
          {event ? (
            <p className="text-sm text-warm">Ikona na ploše, otevře se jako aplikace.</p>
          ) : (
            <p className="text-sm text-warm">
              V Safari klepněte dole na <span className="font-semibold">Sdílet</span> (čtvereček se šipkou) a pak na{' '}
              <span className="font-semibold">Přidat na plochu</span>.
            </p>
          )}
          <div className="mt-3 flex gap-2">
            {event && (
              <button className="btn-primary" onClick={install}>
                Přidat na plochu
              </button>
            )}
            <button className="btn-ghost" onClick={close}>
              {event ? 'Teď ne' : 'Rozumím'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
