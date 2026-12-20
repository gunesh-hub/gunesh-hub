import { useState, useEffect } from 'react'
import { Download, Monitor, Smartphone } from 'lucide-react'
import { Modal } from './Dialogs'

interface InstallEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}
// Capture the install event before the React component mounts.
let deferred: InstallEvent | undefined
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  deferred = e as InstallEvent
  window.dispatchEvent(new Event('installavailable'))
})
export function InstallApp() {
  const [open, show] = useState(false)
  const [installed, mark] = useState(
    () =>
      window.matchMedia('(display-mode: standalone)').matches ||
      !!(navigator as Navigator & { standalone?: boolean }).standalone,
  )
  const [available, ready] = useState(!!deferred)
  useEffect(() => {
    const done = () => {
      mark(true)
      show(false)
      deferred = undefined
    }
    const offered = () => ready(true)
    window.addEventListener('appinstalled', done)
    window.addEventListener('installavailable', offered)
    return () => {
      window.removeEventListener('appinstalled', done)
      window.removeEventListener('installavailable', offered)
    }
  }, [])
  async function request() {
    if (!deferred) return
    const current = deferred
    deferred = undefined
    ready(false)
    try {
      await current.prompt()
      const choice = await current.userChoice
      if (choice.outcome === 'accepted') show(false)
    } catch {
      show(true)
    }
  }
  if (installed) return null
  return (
    <>
      <button className="row installLink" onClick={() => show(true)}>
        <Download />
        Install app
      </button>
      {open && (
        <Modal title="Install Chess Master" close={() => show(false)}>
          <div className="row installHead">
            <img src="/icons/knight-192.png" width={55} height={55} alt="" />
            <p>Open the board from your desktop or home screen in its own window.</p>
          </div>
          {available && (
            <button className="primary" onClick={request}>
              <Download />
              Install on this device
            </button>
          )}
          <h3 className="row">
            <Monitor />
            Chrome on a computer
          </h3>
          <p>
            Open the three-dot menu, choose <b>Cast, save and share</b>, then <b>Install page as app</b>.
            Confirm with <b>Install</b>.
          </p>
          <h3 className="row">
            <Smartphone />
            Android or iPhone
          </h3>
          <p>
            In Android Chrome, open the menu and select <b>Install and create shortcut</b> or{' '}
            <b>Add to Home screen</b>. Choose <b>Install</b>.
          </p>
          <p>
            In iPhone Safari, tap <b>Share</b> and <b>Add to Home Screen</b>. Turn on{' '}
            <b>Open as Web App</b> and tap <b>Add</b>.
          </p>
          <p className="meta">
            Connect to the internet to open the hosted board. Saves stay in this browser. Export a PGN
            before changing browsers, devices or hosting sites.
          </p>
        </Modal>
      )}
    </>
  )
}
