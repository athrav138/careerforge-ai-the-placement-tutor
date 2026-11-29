import { useId } from "react";

export default function Panel({
  children,
  className = "",
  title,
}: {
  children: React.ReactNode;
  className?: string;
  title?: string;
}) {
  const titleId = `panel-title-${useId().replace(/:/g, "")}`;
  const surface = `relative rounded-2xl border border-white/10 bg-[#101c2d]/90 text-slate-100 shadow-[0_16px_40px_rgba(2,8,23,0.24)] ${className}`;

  if (!title) return <div className={surface}>{children}</div>;

  return (
    <section className={surface} aria-labelledby={titleId}>
      <h2 id={titleId} className="border-b border-white/10 px-5 py-4 text-base font-semibold text-white sm:px-6">
        {title}
      </h2>
      {children}
    </section>
  );
}
