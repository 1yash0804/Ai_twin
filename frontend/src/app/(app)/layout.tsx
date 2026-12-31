import AuthGuard from "@/components/auth/AuthGuard";
import CommandPalette from "@/components/dashboard/CommandPalette";
import PageTransition from "@/components/dashboard/PageTransition";
import Sidebar from "@/components/dashboard/Sidebar";
import Topbar from "@/components/dashboard/Topbar";

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthGuard>
      <div className="flex min-h-screen aurora-bg text-white">
        <Sidebar />
        <div className="flex-1 flex flex-col min-w-0">
          <Topbar />
          <main className="flex-1 overflow-y-auto">
            <PageTransition>{children}</PageTransition>
          </main>
        </div>
        <CommandPalette />
      </div>
    </AuthGuard>
  );
}
