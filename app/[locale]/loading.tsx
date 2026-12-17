// Route-level loading state — masks the dynamic product-detail cold start
// (82MB data read on first hit) and any slow navigation.
export default function LocaleLoading() {
  return (
    <main className="flex-1 flex items-center justify-center min-h-[60vh] bg-white">
      <div className="flex flex-col items-center gap-3">
        <svg
          className="animate-spin h-6 w-6 text-gray-400"
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {[...Array(12)].map((_, i) => (
            <rect
              key={i}
              x="11"
              y="2"
              width="2"
              height="5.5"
              rx="1"
              fill="currentColor"
              transform={`rotate(${i * 30} 12 12)`}
              opacity={0.1 + (i / 11) * 0.9}
            />
          ))}
        </svg>
        <span className="text-sm text-gray-400">Loading…</span>
      </div>
    </main>
  );
}
