// Placeholder shown while the first live data loads (after sign-in) and during page navigation.
const bar = (width: string, height = 14) => <div className="skeleton" style={{ width, height }} />;

function SkeletonCard({ lines = 3, tall = false }: { lines?: number; tall?: boolean }) {
  return (
    <div className="card">
      {bar("38%", 18)}
      <div style={{ display: "grid", gap: 12, marginTop: 16 }}>
        {tall ? <div className="skeleton" style={{ height: 260, borderRadius: 12 }} />
          : Array.from({ length: lines }, (_, i) => <div key={i} className="skeleton" style={{ height: 52, borderRadius: 12 }} />)}
      </div>
    </div>
  );
}

export function DashboardSkeleton({ message }: { message?: string }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <header className="top"><h1>Care Home Monitor</h1><span className="live bad"><i className="pulse" />{message ?? "Loading live data…"}</span></header>
      <div className="grid">
        <section className="side"><SkeletonCard /><SkeletonCard lines={2} /></section>
        <section className="main"><SkeletonCard tall /><SkeletonCard lines={2} /><SkeletonCard lines={3} /></section>
      </div>
    </div>
  );
}
