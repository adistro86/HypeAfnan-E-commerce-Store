"use client";

// Locale-level error boundary: catches any client component throw inside the
// [locale] tree (grid, detail, modals) and shows a retry instead of unmounting
// the whole app — the white-screen prevention layer.
export default function LocaleError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="flex-1 flex items-center justify-center min-h-[60vh] bg-white">
      <div className="text-center px-6">
        <h1 className="text-xl font-bold text-gray-800">Something went wrong</h1>
        <p className="mt-2 text-gray-500 text-sm">
          An error occurred while loading this page.
        </p>
        <button
          onClick={reset}
          className="mt-6 px-5 py-2.5 rounded-lg bg-black text-white text-sm font-medium hover:bg-gray-800 transition-colors"
        >
          Try again
        </button>
      </div>
    </main>
  );
}
