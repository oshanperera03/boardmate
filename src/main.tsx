import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { AuthProvider } from './contexts/AuthContext'
import './index.css'
import { BackendConfigurationNotice } from './components/common/BackendConfigurationNotice'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <BackendConfigurationNotice />
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
