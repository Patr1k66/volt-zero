import { createRoot } from 'react-dom/client'
import '@fontsource-variable/manrope'
import '@fontsource-variable/oswald'
import '@fontsource/anton/latin-400.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import '@fontsource/ibm-plex-mono/cyrillic-500.css'
import '@fontsource/ibm-plex-mono/latin-700.css'
import './styles.css'
import App from './App'

const fonts = [
  '400 64px Anton', '700 64px "IBM Plex Mono"', '700 64px "Oswald Variable"',
]
Promise.allSettled(fonts.map(font => document.fonts.load(font,'VOLT газировка'))).then(() => {
  createRoot(document.getElementById('root')!).render(<App />)
})
