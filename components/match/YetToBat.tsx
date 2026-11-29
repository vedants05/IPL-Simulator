import { Fragment, type ReactNode } from "react";

export default function YetToBat({ names, renderName }: {
  names: readonly string[];
  renderName?: (name: string, index: number) => ReactNode;
}) {
  if (!names.length) return null;
  return (
    <div className="px-4 py-2 font-barlow text-xs text-text-secondary">
      <span className="mr-2 font-space-mono text-[9px] font-bold uppercase text-text-primary">Yet to bat</span>
      {renderName ? names.map((name, index) => <Fragment key={index}>{index > 0 && ", "}{renderName(name, index)}</Fragment>) : names.join(", ")}
    </div>
  );
}
