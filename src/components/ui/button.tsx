import Link from "next/link";
import { ArrowRight } from "lucide-react";

type Props = {
  href?: string;
  children: React.ReactNode;
  variant?: "primary" | "secondary";
  className?: string;
  icon?: boolean;
  type?: "button" | "submit";
  disabled?: boolean;
  onClick?: () => void;
};

export default function Button({
  href,
  children,
  variant = "primary",
  className = "",
  icon = true,
  type = "button",
  disabled = false,
  onClick,
}: Props) {
  const base =
    "inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold transition-all duration-200 ease-out focus:outline-none focus-visible:ring-4 focus-visible:ring-[#4dd4df]/25 disabled:pointer-events-none disabled:opacity-60 cursor-pointer motion-reduce:transition-none";
  const styles =
    variant === "primary"
      ? "bg-gradient-to-r from-blue-500 to-[#4dd4df] text-[#071421] shadow-[0_8px_22px_rgba(37,99,235,0.2)] hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(37,99,235,0.28)]"
      : "border border-white/15 bg-white/[0.04] text-slate-200 hover:border-white/25 hover:bg-white/[0.08] hover:text-white";
  const cls = `${base} ${styles} ${className}`;

  if (href) {
    return (
      <Link href={href} className={`${cls} ${disabled ? "pointer-events-none opacity-60" : ""}`} aria-disabled={disabled || undefined} tabIndex={disabled ? -1 : undefined}>
        {children}
        {icon && <ArrowRight size={15} />}
      </Link>
    );
  }
  return (
    <button type={type} className={cls} disabled={disabled} onClick={onClick}>
      {children}
      {icon && <ArrowRight size={15} />}
    </button>
  );
}
