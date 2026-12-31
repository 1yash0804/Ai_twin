"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  Brain,
  CheckSquare,
  LogOut,
  Menu,
  Search,
  X,
} from "lucide-react";
import { clearToken, getToken, getUsernameFromToken } from "@/lib/auth";
import { fetchMeActivities, type ActivityItem } from "@/lib/api";
import { DASHBOARD_NAV_ITEMS } from "./Sidebar";
import { triggerCommandPalette } from "./CommandPalette";

export default function Topbar() {
  const router = useRouter();
  const pathname = usePathname();
  const username = getUsernameFromToken(getToken()) ?? "User";
  const initials = username.slice(0, 2).toUpperCase();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [recentItems, setRecentItems] = useState<ActivityItem[]>([]);
  const bellRef = useRef<HTMLDivElement>(null);

  const handleLogout = () => {
    clearToken();
    router.push("/login");
  };

  useEffect(() => {
    setMobileMenuOpen(false);
    setBellOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!bellOpen) return;
    const token = getToken();
    if (!token) return;
    fetchMeActivities(token)
      .then((items) =>
        setRecentItems(
          items
            .filter(
              (a) =>
                !a.text.startsWith("user:") && !a.text.startsWith("assistant:")
            )
            .slice(0, 5)
        )
      )
      .catch(() => null);
  }, [bellOpen]);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) {
        setBellOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  return (
    <>
      <header className="h-16 sticky top-0 z-30 flex items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 backdrop-blur-xl bg-[#06070A]/80 border-b border-white/[0.08]">
        {/* Left: Mobile Menu Button + Search Trigger */}
        <div className="flex items-center gap-3 flex-1 max-w-md">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="lg:hidden p-2 rounded-xl bg-[#10131C] border border-white/10 text-slate-300 hover:text-white"
            aria-label="Open navigation menu"
          >
            <Menu size={18} />
          </button>

          <button
            type="button"
            onClick={triggerCommandPalette}
            className="flex items-center justify-between gap-3 w-full rounded-xl px-3.5 py-2 bg-[#0B0D13] hover:bg-[#10131C] border border-white/10 hover:border-white/20 transition-colors text-left"
          >
            <span className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-400 truncate">
              <Search className="w-4 h-4 text-indigo-400 shrink-0" />
              <span className="truncate">Search commitments, memories...</span>
            </span>
            <kbd className="hidden sm:inline-block text-[10px] font-mono px-2 py-0.5 rounded bg-white/[0.06] border border-white/10 text-slate-400 shrink-0">
              Ctrl K
            </kbd>
          </button>
        </div>

        {/* Right side actions */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Live Notifications Popover */}
          <div ref={bellRef} className="relative">
            <button
              type="button"
              onClick={() => setBellOpen((o) => !o)}
              className="relative p-2.5 rounded-xl hover:bg-white/[0.06] transition-colors group"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4 text-slate-400 group-hover:text-white transition-colors" />
              <span className="absolute top-2.5 right-2.5 w-1.5 h-1.5 rounded-full bg-emerald-400" />
            </button>

            <AnimatePresence>
              {bellOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.97 }}
                  transition={{ duration: 0.15 }}
                  className="absolute right-0 mt-2 w-80 rounded-2xl aurora-panel border border-white/15 overflow-hidden shadow-2xl z-40"
                >
                  <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
                    <span className="text-xs font-semibold text-white">
                      Recent Extractions
                    </span>
                    <Link
                      href="/dashboard/activity"
                      className="text-[11px] font-mono text-indigo-400 hover:underline"
                    >
                      View all
                    </Link>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-white/[0.06]">
                    {recentItems.length === 0 ? (
                      <p className="px-4 py-8 text-center text-xs text-slate-500">
                        No recent extractions yet.
                      </p>
                    ) : (
                      recentItems.map((item) => (
                        <Link
                          key={item.id}
                          href={
                            item.type === "memory"
                              ? "/dashboard/memory"
                              : "/dashboard/tasks"
                          }
                          className="flex items-start gap-3 px-4 py-3 hover:bg-white/[0.04] transition-colors"
                        >
                          <div className="mt-0.5 w-6 h-6 rounded-lg bg-white/[0.05] border border-white/10 flex items-center justify-center shrink-0">
                            {item.type === "memory" ? (
                              <Brain size={12} className="text-indigo-400" />
                            ) : (
                              <CheckSquare size={12} className="text-amber-400" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium text-slate-200 line-clamp-2">
                              {item.text
                                .replace(/^\[From [^\]]+\]\s*/i, "")
                                .replace(/^\[[A-Z_]+\]\s*/, "")}
                            </p>
                            <span className="text-[10px] font-mono uppercase text-slate-500">
                              {item.type} · {item.source}
                            </span>
                          </div>
                        </Link>
                      ))
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="p-2.5 rounded-xl hover:bg-white/[0.06] transition-colors group"
            aria-label="Logout"
            title="Sign out"
          >
            <LogOut className="w-4 h-4 text-slate-400 group-hover:text-rose-400 transition-colors" />
          </button>

          <div className="hidden sm:block h-5 w-px mx-1 bg-white/10" />

          <Link
            href="/dashboard/settings"
            className="flex items-center gap-3 hover:opacity-90 transition-opacity"
          >
            <div className="text-right hidden sm:block">
              <p className="text-sm font-semibold leading-none text-white">
                {username}
              </p>
              <p className="text-[10px] font-mono uppercase tracking-[0.16em] mt-1.5 text-emerald-400">
                Obsidian Vault
              </p>
            </div>
            <div className="w-9 h-9 rounded-xl flex items-center justify-center text-xs font-mono font-bold bg-gradient-to-br from-indigo-500/20 to-emerald-500/20 border border-white/15 text-white">
              {initials}
            </div>
          </Link>
        </div>
      </header>

      {/* Mobile Slide-Over Navigation Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 lg:hidden bg-black/75 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          >
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-72 h-full bg-[#080A0F] border-r border-white/10 flex flex-col"
            >
              <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
                <span className="font-semibold text-base text-white">
                  Twin<span className="text-indigo-400">Labs</span>
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-2 rounded-lg text-slate-400 hover:text-white"
                >
                  <X size={18} />
                </button>
              </div>
              <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
                {DASHBOARD_NAV_ITEMS.map((item) => {
                  const isActive = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-medium transition-colors ${
                        isActive
                          ? "bg-indigo-500/15 text-white border border-indigo-400/30"
                          : "text-slate-400 hover:text-white hover:bg-white/[0.04]"
                      }`}
                    >
                      <item.icon
                        size={16}
                        className={isActive ? "text-indigo-400" : "text-slate-500"}
                      />
                      {item.label}
                    </Link>
                  );
                })}
              </nav>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
