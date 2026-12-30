import { createRoot } from 'react-dom/client'
import App from './App'
import './styles/base.css'
import './styles/map.css'
import './styles/analysis.css'
import './styles/responsive.css'
import './styles/clock.css'
import './styles/finish.css'
import './styles/service.css'

createRoot(document.getElementById('root')!).render(<App />)
