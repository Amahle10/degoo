import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom'
import { Landing } from './landing'
import { AuthPage, Dashboard } from './dashboard'
import { QuotePage, Storefront, Tracking } from './storefront'
import './styles.css'

function App() {
  const location = useLocation()
  useEffect(() => {
    if (!location.hash) window.scrollTo(0, 0)
  }, [location.pathname, location.hash])
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<AuthPage />} />
      <Route path="/register" element={<AuthPage register />} />
      <Route path="/store/:slug" element={<Storefront />} />
      <Route path="/track/:token" element={<Tracking />} />
      <Route path="/quote/:token" element={<QuotePage />} />
      <Route path="/dashboard/:section?" element={<Dashboard />} />
      <Route
        path="*"
        element={
          <main className="narrow page-pad stack">
            <h1>Page not found</h1>
            <Link to="/">Back to Degoo</Link>
          </main>
        }
      />
    </Routes>
  )
}
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>
)
