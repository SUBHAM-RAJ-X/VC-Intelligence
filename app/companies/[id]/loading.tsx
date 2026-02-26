export default function CompanyDetailLoading() {
  return (
    <div className="loading-shell">
      <div className="loading-line title" />
      <div className="loading-box" />
      <div className="loading-box" />
      <div className="loading-table">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="loading-row" />
        ))}
      </div>
    </div>
  );
}
