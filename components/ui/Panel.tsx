import type { ReactNode } from "react";

type Props = {
  eyebrow?: string;
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
};

/** A raised surface with an optional small-caps label. */
export function Panel({ eyebrow, title, action, children, className = "" }: Props) {
  return (
    <section
      className={`rounded-2xl border border-bone/10 bg-coal/80 p-5 shadow-[0_20px_50px_-25px_rgb(0_0_0/0.9)] backdrop-blur-sm ${className}`}
    >
      {(eyebrow || title || action) && (
        <header className="mb-4 flex items-end justify-between gap-3">
          <div>
            {eyebrow && <p className="text-[0.7rem] font-semibold uppercase tracking-[0.25em] text-ash">{eyebrow}</p>}
            {title && <h2 className="mt-1 font-display text-2xl leading-tight text-bone">{title}</h2>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}
