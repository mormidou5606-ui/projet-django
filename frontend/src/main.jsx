import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { AuthProvider } from './auth'
import { LanguageProvider } from './i18n'
import './index.css'
import './institution.css'
import '@fontsource-variable/inter'
import '@fontsource-variable/noto-sans-arabic'
import './system.css'
import './command.css'
import './workspace.css'
import './maroc.css'
import './theme.css'
import './motion.css'
document.documentElement.dataset.motion=localStorage.getItem('ui.motion')||'auto'
document.documentElement.dataset.density=localStorage.getItem('density')||'normal'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <LanguageProvider>
          <App />
        </LanguageProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
