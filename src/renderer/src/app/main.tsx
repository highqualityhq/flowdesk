import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import { GeneralPage } from './pages/GeneralPage'
import { DictionaryPage } from './pages/DictionaryPage'
import { ReplacementsPage } from './pages/ReplacementsPage'
import { SnippetsPage } from './pages/SnippetsPage'
import { AppStylesPage } from './pages/AppStylesPage'
import { HistoryPage } from './pages/HistoryPage'

const PAGES = [
  { id: 'general', label: 'Setup & General', component: GeneralPage },
  { id: 'dictionary', label: 'Dictionary', component: DictionaryPage },
  { id: 'replacements', label: 'Replacements', component: ReplacementsPage },
  { id: 'snippets', label: 'Snippets', component: SnippetsPage },
  { id: 'appstyles', label: 'App Styles', component: AppStylesPage },
  { id: 'history', label: 'History', component: HistoryPage }
] as const

function App(): React.JSX.Element {
  const [page, setPage] = useState<string>('general')
  const Active = PAGES.find((p) => p.id === page)?.component ?? GeneralPage
  return (
    <div className="layout">
      <nav className="sidebar">
        <div className="brand">🎙 FlowDesk</div>
        {PAGES.map((p) => (
          <button
            key={p.id}
            className={page === p.id ? 'active' : ''}
            onClick={() => setPage(p.id)}
          >
            {p.label}
          </button>
        ))}
      </nav>
      <main className="content">
        <Active />
      </main>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
