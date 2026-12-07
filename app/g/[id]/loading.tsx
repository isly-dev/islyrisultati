export default function Loading() {
  return (
    <main aria-busy="true" className="animate-pulse pt-6">
      <div className="mb-6 h-8 w-2/3 bg-tint" />
      <div className="mb-3 h-14 w-full bg-tint" />
      {Array.from({ length: 5 }, (_, i) => <div key={i} className="my-3 h-20 w-full border border-line bg-paper shadow-lift" />)}
      <span className="sr-only">Caricamento…</span>
    </main>
  );
}
