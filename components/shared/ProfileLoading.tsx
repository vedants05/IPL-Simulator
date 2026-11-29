import type { ReactNode } from "react";

function Block({ className }: { className: string }) {
  return <div className={`rounded-sm bg-border/35 ${className}`} />;
}

function Panel({ className, children }: { className?: string; children?: ReactNode }) {
  return <div className={`min-h-0 overflow-hidden rounded border border-border bg-surface p-2 ${className ?? ""}`}>
    <div className="mb-2 border-b border-border pb-1"><Block className="h-2 w-20 max-w-full" /></div>
    {children}
  </div>;
}

function Rows({ count }: { count: number }) {
  return Array.from({ length: count }, (_, index) => (
    <div key={index} className="flex items-center gap-2 border-b border-border/50 py-1.5">
      <Block className="h-2 w-6" /><Block className="h-2 w-2/5" /><Block className="ml-auto h-2 w-7" />
    </div>
  ));
}

function PlayerSkeleton() {
  return <>
    <div className="flex h-28 shrink-0 items-center gap-3 border-b-2 border-border px-4">
      <Block className="h-20 w-16 shrink-0 border border-border" />
      <div className="flex-1 space-y-2">
        <Block className="h-2 w-24" />
        <div className="flex items-center gap-3"><Block className="h-9 w-48" /><Block className="h-5 w-32" /></div>
        <Block className="h-2 w-2/5" />
      </div>
      {[0, 1].map(index => <div key={index} className="flex h-24 w-28 flex-col justify-center gap-2 border-l border-border pl-3"><Block className="h-10 w-14" /><Block className="h-2 w-8" /><Block className="h-2 w-16" /></div>)}
      <div className="ml-8 flex flex-col gap-1">{[0, 1, 2].map(index => <Block key={index} className="size-7 border border-border" />)}</div>
    </div>
    <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,2.8fr)_minmax(300px,0.95fr)] gap-2.5 p-3">
      <div className="grid min-h-0 grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,0.43fr)] grid-rows-[42%_23%_minmax(0,1fr)] gap-2">
        <Panel className="col-start-1 row-start-1"><Rows count={10} /></Panel>
        <Panel className="col-start-1 row-start-2"><Block className="mx-auto mt-4 h-2 w-20" /></Panel>
        <Panel className="col-start-2 row-span-2 row-start-1"><Block className="my-4 h-12 w-full" /><div className="grid grid-cols-3 gap-1">{[0, 1, 2].map(index => <Block key={index} className="h-8" />)}</div><Rows count={3} /></Panel>
        <div className="col-span-2 col-start-1 row-start-3 grid min-h-0 grid-cols-[1fr_0.9fr_1.6fr] gap-2">
          {[0, 1, 2].map(index => <Panel key={index}><Rows count={4} /></Panel>)}
        </div>
        <div className="col-start-3 row-span-3 row-start-1 flex min-h-0 flex-col gap-1">
          <div className="grid grid-cols-2 gap-1 rounded border border-border p-0.5"><Block className="h-4" /><Block className="h-4" /></div>
          {[0, 1, 2, 3].map(index => <Panel key={index}><Block className="h-4 w-4/5" /></Panel>)}
          <Panel className="flex-1"><Block className="mx-auto mt-3 h-2/3 w-9" /></Panel>
        </div>
      </div>
      <Panel><Rows count={8} /></Panel>
    </div>
  </>;
}

function StaffSkeleton() {
  return <>
    <div className="flex min-h-24 shrink-0 items-center justify-between gap-4 border-b-2 border-border px-6 py-4">
      <div className="flex items-center gap-4">
        <Block className="size-14 !rounded-full" />
        <div className="space-y-2"><Block className="h-2 w-20" /><Block className="h-8 w-48" /><Block className="h-2 w-36" /></div>
      </div>
      <div className="flex items-center gap-2"><Block className="h-14 w-48" /><Block className="h-14 w-64" /><Block className="size-9" /></div>
    </div>
    <div className="grid min-h-0 flex-1 grid-cols-[21.5rem_minmax(0,1fr)] gap-2 bg-bg/40 p-2">
      <div className="flex min-h-0 flex-col gap-2">
        <div className="grid min-h-[4.5rem] grid-cols-3 gap-1 rounded border border-border bg-surface p-3">{[0, 1, 2].map(index => <Block key={index} className="h-full" />)}</div>
        <Panel className="h-[200px] shrink-0"><Block className="h-5 w-3/5" /></Panel>
        <Panel className="flex-1"><Rows count={5} /></Panel>
      </div>
      <div className="flex min-h-0 flex-col gap-2">
        <Panel><div className="grid grid-cols-3 gap-2">{[0, 1, 2].map(index => <Block key={index} className="h-16" />)}</div></Panel>
        <Panel className="flex-[2]"><div className="grid grid-cols-3 gap-5">{[0, 1, 2].map(index => <div key={index}><Block className="mb-2 h-3 w-24" /><Rows count={5} /></div>)}</div></Panel>
        <Panel className="flex-1"><div className="grid grid-cols-3 gap-5">{[0, 1, 2].map(index => <div key={index}><Rows count={3} /></div>)}</div></Panel>
      </div>
    </div>
  </>;
}

export default function ProfileLoading({ kind }: { kind: "player" | "staff" }) {
  return (
    <div role="status" className="h-[calc(100vh-3rem)] min-h-0 overflow-hidden bg-surface">
      <span className="sr-only">Loading {kind} profile</span>
      <div aria-hidden="true" className="flex h-full min-h-0 flex-col motion-safe:animate-pulse">
        {kind === "player" ? <PlayerSkeleton /> : <StaffSkeleton />}
      </div>
    </div>
  );
}
