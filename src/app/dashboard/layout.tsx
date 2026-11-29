import Sidebar from "@/components/dashboard/sidebar";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="dashboard-shell min-h-screen bg-[#08111f] text-slate-100 md:flex">
      <Sidebar />
      <main className="min-w-0 flex-1 px-4 pb-8 pt-24 sm:px-6 md:px-8 md:py-8 xl:px-10">
        <div className="mx-auto w-full max-w-7xl">{children}</div>
      </main>
    </div>
  );
}
