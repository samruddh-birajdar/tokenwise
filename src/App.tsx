import Sidebar from './components/Sidebar'
import Header from './components/Header'
import WorkloadForm from './components/WorkloadForm'
import PublicReport from './components/PublicReport'
import './App.css'

function App() {
  const reportMatch = window.location.pathname.match(/^\/report\/([0-9a-f-]{36})\/?$/i)
  if (reportMatch) return <PublicReport reportId={reportMatch[1]} />

  return (
    <div className="app-layout">
      <Sidebar />

      <main className="main-content">
        <Header />

        <div className="content-container">
          <WorkloadForm />
        </div>
      </main>
    </div>
  )
}

export default App