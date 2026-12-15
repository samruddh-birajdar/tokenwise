function Header() {
  return (
    <header className="page-header">
      <div>
        <div className="breadcrumb">
          Workspace <span>/</span> Cost Optimizer
        </div>

        <h1>Understand your LLM spending.</h1>

        <p>
          Map your AI workload and discover where you can reduce costs
          without compromising quality.
        </p>
      </div>

      <div className="header-status">
        <span className="status-dot"></span>
        Pricing intelligence
      </div>
    </header>
  )
}

export default Header