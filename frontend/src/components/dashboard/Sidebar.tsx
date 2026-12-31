"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Layers2,
  Inbox,
  CheckSquare,
  Activity,
  Brain,
  Settings,
  Send,
  Sparkles,
} from "lucide-react";


export const DASHBOARD_NAV_ITEMS = [
  { label: "Inbox", href: "/dashboard", icon: Inbox },
  { label: "Tasks", href: "/dashboard/tasks", icon: CheckSquare },
  { label: "Memories", href: "/dashboard/memory", icon: Brain },
  { label: "Ask Twin", href: "/dashboard/twin", icon: Sparkles },
  { label: "Connections", href: "/dashboard/telegram", icon: Send },
  { label: "Activity", href: "/dashboard/activity", icon: Activity },
  { label: "Settings", href: "/dashboard/settings", icon: Settings },
];

export default function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="hidden lg:flex flex-col h-screen sticky top-0 w-56 bg-[#15151e] border-r border-white/[0.08]">
      {/* Logo */}
      <div className="h-16 flex items-center justify-between px-6 border-b border-white/[0.08]">
        <Link href="/dashboard" className="flex items-center gap-2.5 group">
          <Layers2 className="text-[#c8bfff]" size={24}/>
          <span className="text-lg font-semibold tracking-tight">TwinLabs</span>
        </Link>
      </div>
      {/* Nav */}
      <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
        {DASHBOARD_NAV_ITEMS.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              aria-current={isActive ? "page" : undefined}
              href={item.href}
              prefetch={false}
              className={`relative flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition-all duration-150 font-medium text-sm group ${
                isActive
                  ? "bg-[#302b46] text-white border border-transparent"
                  : "text-slate-400 hover:text-white hover:bg-white/[0.04] border border-transparent"
              }`}
            >
              {isActive && (
                <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#c8bfff]" />
              )}
              <item.icon
                className={`w-4 h-4 transition-colors ${
                  isActive
                    ? "text-[#c8bfff]"
                    : "text-slate-500 group-hover:text-slate-300"
                }`}
              />
              {item.label}
            </Link>
          );
        })}
      </nav>

    </aside>
  );
}
