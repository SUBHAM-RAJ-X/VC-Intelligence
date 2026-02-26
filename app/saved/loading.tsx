export default function SavedLoading() {
  return (
    <div className="loading-shell">
      <div className="loading-line title" />
      <div className="loading-table">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="loading-row" />
        ))}
      </div>
    </div>
  );
}
