function Header() {
  return (
    <header className="page-header">
      <div>
        <div className="breadcrumb">
          Workspace <span>/</span> Cost Optimizer
        </div>

        <h1>Understand your LLM spending.</h1>

        <p>
          Model the economics of your AI workload, compare priced alternatives,
          and see where practical savings could change your monthly bill.
        </p>
      </div>

      <div className="header-status">
        <span className="status-dot" aria-hidden="true"></span>
        Model pricing catalog
      </div>
    </header>
  )
}

export default Header