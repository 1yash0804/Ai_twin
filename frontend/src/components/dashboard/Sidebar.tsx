"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  CheckSquare,
  Activity,
  Brain,
  Settings,
  Send,
  Sparkles,
  Command,
  ShieldCheck,
} from "lucide-react";
import { triggerCommandPalette } from "./CommandPalette";

export const DASHBOARD_NAV_ITEMS = [
  { label: "Overview", href: "/dashboard", icon: LayoutDashboard },
  { label: "Commitments", href: "/dashboard/tasks", icon: CheckSquare },
  { label: "Client Memory", href: "/dashboard/memory", icon: Brain },
  { label: "AI Twin", href: "/dashboard/twin", icon: Sparkles },
  { label: "Channels & Chats", href: "/dashboard/telegram", icon: Send },
  { label: "Activity Log", href: "/dashboard/activity", icon: Activity },
  { label: "Settings & Vault", href: "/dashboard/settings", icon: Settings },
];

export default function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="hidden lg:flex flex-col h-screen sticky top-0 w-64 xl:w-72 bg-[#080A0F] border-r border-white/[0.08]">
      {/* Logo */}
      <div className="h-16 flex items-center justify-between px-6 border-b border-white/[0.08]">
        <Link href="/dashboard" className="flex items-center gap-2.5 group">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-white to-slate-200 text-[#06070A] flex items-center justify-center font-bold text-xs shadow-sm group-hover:scale-105 transition-transform">
            TL
          </div>
          <span className="font-semibold text-base tracking-tight text-white">
            Twin<span className="text-indigo-400">Labs</span>
          </span>
        </Link>
        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-400">
          v2.4
        </span>
      </div>

      {/* Quick Command Trigger */}
      <div className="px-4 pt-4">
        <button
          type="button"
          onClick={triggerCommandPalette}
          className="w-full flex items-center justify-between px-3.5 py-2 rounded-xl bg-[#10131C] hover:bg-[#161B26] border border-white/10 text-xs text-slate-400 hover:text-white transition-colors"
        >
          <span className="flex items-center gap-2">
            <Command size={13} className="text-indigo-400" />
            Quick Jump...
          </span>
          <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/10 text-slate-400">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Nav */}
      <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
        {DASHBOARD_NAV_ITEMS.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`relative flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition-all duration-150 font-medium text-sm group ${
                isActive
                  ? "bg-gradient-to-r from-indigo-500/15 via-white/[0.06] to-transparent text-white border border-white/12 shadow-sm"
                  : "text-slate-400 hover:text-white hover:bg-white/[0.04] border border-transparent"
              }`}
            >
              {isActive && (
                <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-indigo-400" />
              )}
              <item.icon
                className={`w-4 h-4 transition-colors ${
                  isActive
                    ? "text-indigo-400"
                    : "text-slate-500 group-hover:text-slate-300"
                }`}
              />
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* Vault status footer */}
      <div className="p-4 border-t border-white/[0.08]">
        <Link
          href="/dashboard/settings"
          className="block p-3.5 rounded-xl aurora-card group"
        >
          <div className="flex items-center justify-between mb-1.5">
            <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-slate-400">
              Local-First Vault
            </p>
            <ShieldCheck size={13} className="text-emerald-400" />
          </div>
          <div className="flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
            </span>
            <p className="text-xs font-medium text-slate-200 group-hover:text-white transition-colors">
              RSA-2048 Active
            </p>
          </div>
        </Link>
      </div>
    </aside>
  );
}
