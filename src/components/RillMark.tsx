export function RillMark({ className = "" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 44 44"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M4 36V19A11 11 0 0 1 15 8h1.75l2.75 5.5H15a5.5 5.5 0 0 0-5.5 5.5v17H4Z" />
      <path className="rill-mark-accent" d="M34.4 8H40L26.1 36h-5.6L34.4 8Z" />
      <path d="M20.5 8h5.6L40 36h-5.6L20.5 8Z" />
    </svg>
  );
}
