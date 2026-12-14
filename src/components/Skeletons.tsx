export function DashboardSkeleton() {
  return (
    <div className="skeleton-wrap" aria-busy="true">
      <span className="sr-only" role="status">
        Reading all your payment streams…
      </span>
      <div className="skeleton-metrics">
        <div className="skeleton-block skeleton-metric" />
        <div className="skeleton-block skeleton-metric" />
        <div className="skeleton-block skeleton-metric" />
        <div className="skeleton-block skeleton-metric" />
      </div>
      <div className="skeleton-columns">
        <div className="skeleton-block skeleton-chart" />
        <div className="skeleton-block skeleton-chart" />
      </div>
    </div>
  );
}

export function StreamsSkeleton() {
  return (
    <div className="skeleton-wrap" aria-busy="true">
      <span className="sr-only" role="status">
        Reading your streams…
      </span>
      <div className="skeleton-block skeleton-row" />
      <div className="skeleton-block skeleton-row" />
      <div className="skeleton-block skeleton-row" />
      <div className="skeleton-block skeleton-row" />
    </div>
  );
}

export function StreamDetailSkeleton() {
  return (
    <div className="skeleton-wrap" aria-busy="true">
      <span className="sr-only" role="status">
        Reading this stream…
      </span>
      <div className="skeleton-block skeleton-card" />
      <div className="skeleton-block skeleton-bars" />
      <div className="skeleton-block skeleton-row" />
    </div>
  );
}
