import BrandLogo from "@/components/brand-logo";

export default function AuthLoading({ label }: { label: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#08111f] px-5 text-white">
      <div role="status" className="flex w-full max-w-sm flex-col items-center gap-5 rounded-2xl border border-white/10 bg-[#101c2d] p-6 text-center">
        <BrandLogo className="h-10 w-40" />
        <span className="text-sm text-slate-300">{label}</span>
      </div>
    </main>
  );
}
