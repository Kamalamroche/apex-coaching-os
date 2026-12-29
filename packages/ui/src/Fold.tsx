import type { ReactNode } from "react";

/**
 * A long list folded behind one big tappable row, so pages stay short for one-thumb scrolling.
 * Native <details>: works without JavaScript and with screen readers. Nothing inside is removed.
 */
export function Fold({ title, meta, open, children, className }: { title: ReactNode; meta?: ReactNode; open?: boolean; children: ReactNode; className?: string }) {
  return (
    <details className={`fold${className ? ` ${className}` : ""}`} open={open}>
      <summary><span className="fold-t">{title}</span>{meta != null && <span className="fold-m">{meta}</span>}<i className="fold-c" aria-hidden="true" /></summary>
      <div className="fold-b">{children}</div>
    </details>
  );
}
