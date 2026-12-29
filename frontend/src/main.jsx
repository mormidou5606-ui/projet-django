import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { AuthProvider } from './shared/auth/AuthProvider.jsx'
import { LanguageProvider } from './shared/i18n/i18n.jsx'
import './shared/styles/index.css'
import './shared/styles/institution.css'
import '@fontsource-variable/inter'
import '@fontsource-variable/noto-sans-arabic'
import './shared/styles/system.css'
import './shared/styles/command.css'
import './shared/styles/workspace.css'
import './shared/styles/maroc.css'
import './shared/styles/theme.css'
import './shared/styles/motion.css'
document.documentElement.dataset.motion=localStorage.getItem('ui.motion')||'auto'
document.documentElement.dataset.density=localStorage.getItem('density')||'normal'
import App from './app/App.jsx'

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
