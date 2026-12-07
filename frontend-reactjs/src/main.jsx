import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import ErrorBoundary from './components/common/ErrorBoundary.jsx'
import { installClientErrorReporting } from './utils/clientErrorReporter.js'

// OWASP A09-8: window errors and unhandled promise rejections are reported to the backend (production only)
installClientErrorReporting()

createRoot(document.getElementById('root')).render(
  // <StrictMode>
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
  // </StrictMode>,
)
