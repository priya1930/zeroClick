import { Link } from 'react-router';

export default function NotFound() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4 py-12">
      <div className="text-center">
        <p className="mb-3 inline-flex rounded-full bg-[var(--zc-accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--zc-accent-strong)]">
          Error
        </p>
        <h1 className="mb-2 text-5xl font-bold tracking-tight text-[var(--zc-text)]">404</h1>
        <p className="mb-8 text-base text-[var(--zc-text-muted)]">Page not found</p>
        <Link
          to="/"
          className="inline-flex h-9 items-center rounded-lg bg-[var(--zc-accent)] px-4 text-sm font-semibold text-[var(--zc-accent-contrast)] shadow-sm transition-colors hover:bg-[var(--zc-accent-hover)]"
        >
          Go to Home
        </Link>
      </div>
    </div>
  );
}
