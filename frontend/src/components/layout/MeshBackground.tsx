/** Soft indigo/violet gradient mesh used behind auth and landing pages. */
export function MeshBackground() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
      <div className="absolute inset-0 bg-gradient-to-br from-indigo-50 via-white to-violet-50" />
      <div className="absolute -top-24 left-1/4 size-96 animate-pulse rounded-full bg-indigo-200 opacity-40 blur-3xl" />
      <div className="absolute right-1/4 -bottom-24 size-96 animate-pulse rounded-full bg-violet-200 opacity-40 blur-3xl" />
      <div className="absolute top-1/3 -right-24 size-72 rounded-full bg-sky-100 opacity-40 blur-3xl" />
    </div>
  );
}
