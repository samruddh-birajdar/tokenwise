function Sidebar() {
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-icon">T</div>
        <span>tokenwise</span>
      </div>

      <div className="sidebar-section">
        <p className="sidebar-label">WORKSPACE</p>

        <nav>
          <a href="#" className="nav-item active">
            <span>◈</span>
            Cost Optimizer
          </a>

          <a href="#" className="nav-item">
            <span>▤</span>
            Saved Reports
          </a>
        </nav>
      </div>

      <div className="sidebar-bottom">
        <div className="sidebar-help">
          <span className="help-icon">?</span>
          <div>
            <strong>Need help?</strong>
            <p>Learn how TokenWise works.</p>
          </div>
        </div>

        <div className="sidebar-footer">
          Built for smarter AI spending
        </div>
      </div>
    </aside>
  )
}

export default Sidebar