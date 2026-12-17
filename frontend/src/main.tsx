import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { LucideProvider } from 'lucide-react'
import './index.css'
import App from './app'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <LucideProvider strokeWidth={1.7}>
        <App />
      </LucideProvider>
    </BrowserRouter>
  </StrictMode>,
)
