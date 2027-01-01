import { createRoot } from 'react-dom/client'
import App from './App'
import { initMotion } from './ui/preference'
import './styles/base.css'
import './styles/map.css'
import './styles/analysis.css'
import './styles/responsive.css'
import './styles/clock.css'
import './styles/finish.css'
import './styles/service.css'
import './styles/workspace.css'
import './styles/plot.css'
import './styles/procedure.css'
import './styles/torch.css'

initMotion()
createRoot(document.getElementById('root')!).render(<App />)
