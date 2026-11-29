export default function StadiumProfileLoading() {
  return (
    <div role="status" className="flex h-[calc(100vh-3rem)] flex-col bg-bg">
      <span className="sr-only">Loading stadium profile</span>
      <div aria-hidden="true" className="flex min-h-0 flex-1 flex-col motion-safe:animate-pulse">
        <div className="flex h-28 shrink-0 items-center gap-4 border-b border-border bg-surface px-6">
          <div className="size-12 rounded-full bg-border/20" />
          <div className="space-y-2"><div className="h-8 w-64 rounded bg-border/20" /><div className="h-2 w-40 rounded bg-border/20" /></div>
        </div>
        <div className="flex h-10 shrink-0 items-center gap-5 border-b border-border px-6">
          {Array.from({ length: 6 }, (_, index) => <div key={index} className="h-2 w-20 rounded bg-border/20" />)}
        </div>
      </div>
    </div>
  );
}
