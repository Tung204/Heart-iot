export function SignalMark({ className }: { className?: string }) {
  return (
    <span className={`signal-mark${className ? ` ${className}` : ''}`} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none">
        <path d="M2 12h4l2.4-4.1 3.3 8.6 3.4-11 2.4 6.5H22" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}
