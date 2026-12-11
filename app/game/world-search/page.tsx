import type { Metadata } from "next";
import { Suspense } from "react";
import WorldSearch from "@/components/world-search/WorldSearch";

export const metadata: Metadata = {
  title: "World Search",
};

export default function WorldSearchPage() {
  return <Suspense fallback={<p className="p-4 text-sm text-text-secondary">Loading World Search…</p>}><WorldSearch /></Suspense>;
}
