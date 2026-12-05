// Branded 404 for the [locale] tree (product pages, invalid routes).
// English-only for now like the rest of the hardcoded copy (Phase 3 localizes);
// must not depend on next-intl providers because notFound() can be thrown from
// the layout itself (invalid locale) where the provider isn't mounted.
import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex-1 flex items-center justify-center min-h-[60vh] bg-white">
      <div className="text-center px-6">
        <h1 className="text-6xl font-bold text-gray-200">404</h1>
        <h2 className="mt-3 text-xl font-bold text-gray-800">Page not found</h2>
        <p className="mt-2 text-gray-500 text-sm">
          The page you are looking for does not exist or has been removed.
        </p>
        <Link
          href="/"
          className="inline-block mt-6 px-5 py-2.5 rounded-lg bg-black text-white text-sm font-medium hover:bg-gray-800 transition-colors"
        >
          Back to home
        </Link>
      </div>
    </main>
  );
}
