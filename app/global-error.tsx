"use client";

// Last-resort boundary: catches render errors in the ROOT layout itself.
// Without this, a root-level throw unmounts the whole React tree —
// the November 2026 white-screen incident.
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    // global-error replaces the root layout — it must render its own <html>/<body>
    <html lang="en">
      <body className="min-h-screen flex items-center justify-center bg-white">
        <div className="text-center px-6">
          <h1 className="text-2xl font-bold text-gray-800">Something went wrong</h1>
          <p className="mt-2 text-gray-500 text-sm">
            An unexpected error occurred. Please try again.
          </p>
          <button
            onClick={reset}
            className="mt-6 px-5 py-2.5 rounded-lg bg-black text-white text-sm font-medium hover:bg-gray-800 transition-colors"
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
