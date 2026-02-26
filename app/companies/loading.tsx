export default function CompaniesLoading() {
  return (
    <div className="loading-shell">
      <div className="loading-line title" />
      <div className="loading-grid">
        <div className="loading-box" />
        <div className="loading-box" />
        <div className="loading-box" />
        <div className="loading-box" />
        <div className="loading-box" />
      </div>
      <div className="loading-table">
        {Array.from({ length: 10 }).map((_, index) => (
          <div key={index} className="loading-row" />
        ))}
      </div>
    </div>
  );
}
