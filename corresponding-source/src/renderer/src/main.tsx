import './styles/index.css'
import { initializeLanguage } from './i18n'
import { StrictMode, type ComponentType } from 'react'
import { createRoot } from 'react-dom/client'
import './store/appearance'
import { WindowFrame } from './components/WindowFrame'

const hash = window.location.hash
const view = hash === '#panel' ? 'panel' : hash === '#reasons' ? 'reasons' : hash === '#capture' ? 'capture' : 'main'

if (view !== 'main') {
  // The panel, the reason picker and the capture box are transparent windows; their cards draw their own background.
  document.documentElement.style.background = 'transparent'
  document.body.style.background = 'transparent'
}

// Load only the current window's screen module in parallel with language init
// (no waterfall, and main never parses auxiliary popup bundles or vice versa).
const loadView: Promise<ComponentType> =
  view === 'main'
    ? import('./App').then((m) => m.App)
    : view === 'panel'
      ? import('./screens/FloatingPanel').then((m) => m.FloatingPanel)
      : view === 'reasons'
        ? import('./screens/ReasonPicker').then((m) => m.ReasonPicker)
        : import('./screens/CaptureBox').then((m) => m.CaptureBox)

void Promise.all([initializeLanguage(), loadView]).then(([, View]) => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>{view === 'main' ? <WindowFrame><View /></WindowFrame> : <View />}</StrictMode>
  )
})
