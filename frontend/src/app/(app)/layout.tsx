import AuthGuard from "@/components/auth/AuthGuard";
import CommandPalette from "@/components/dashboard/CommandPalette";
import Sidebar from "@/components/dashboard/Sidebar";
import Topbar from "@/components/dashboard/Topbar";

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthGuard>
      <div className="sky-workspace">
        <Sidebar />
        <div className="sky-main min-w-0">
          <Topbar />
          <main className="sky-paper">
            {children}
          </main>
        </div>
        <CommandPalette />
      </div>
    </AuthGuard>
  );
}
