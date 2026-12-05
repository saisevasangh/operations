/** Shown instantly while a page loads, so a click never feels dead. */
export default function Loading() {
  return (
    <div className="view" aria-busy="true" aria-live="polite">
      <span className="sr">Loading…</span>
      <div className="kpis">{[0, 1, 2, 3].map((i) => <div key={i} className="sk" style={{ height: 92 }} />)}</div>
      <div className="sk" style={{ height: 40, width: "45%" }} />
      <div className="sk" style={{ height: 320 }} />
    </div>
  );
}
