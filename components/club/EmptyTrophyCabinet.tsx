import { Trophy } from "lucide-react";

export default function EmptyTrophyCabinet() {
  return <div className="relative flex min-h-0 flex-1 items-center justify-center border-b-4 border-border/70 text-center">
    <svg aria-hidden="true" className="absolute left-0 top-0 h-14 w-20 text-stone-300/40" viewBox="0 0 80 56" fill="none" stroke="currentColor" strokeWidth="1">
      <path d="M0 0h80M0 0v56M0 0l72 44M0 0l28 54M0 0l55 54M0 0l78 20M15 0q-2 12-15 12M31 0q-3 25-31 25M49 0q-5 40-49 40M66 0Q60 52 0 54" />
    </svg>
    <div className="text-stone-300/70"><Trophy size={30} className="mx-auto opacity-40" aria-hidden="true" /><p className="mt-2 font-space-mono text-[9px] uppercase">No titles won yet</p></div>
    <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1 bg-text-secondary/20" />
  </div>;
}
