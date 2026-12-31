"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ThemeToggle } from "@/components/ThemeProvider";
import Mark from "@/components/TwinMark";
import { usePathname, useRouter } from "next/navigation";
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
import { logout, fetchMeActivities, type ActivityItem } from "@/lib/api";
import { DASHBOARD_NAV_ITEMS } from "./Sidebar";
import { triggerCommandPalette } from "./CommandPalette";

export default function Topbar() {
  const path = usePathname();
  return <Navigation key={path}/>;
}

function Navigation() {
  const router = useRouter();
  const pathname = usePathname();
  const username = getUsernameFromToken(getToken()) ?? "User";
  const initials = username.slice(0, 2).toUpperCase();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [recentItems, setRecentItems] = useState<ActivityItem[]>([]);
  const bellRef = useRef<HTMLDivElement>(null);

  const [signingOut, setSigningOut] = useState(false);
  const [logoutError, setLogoutError] = useState(false);
  const handleLogout = async () => {
    setSigningOut(true);
    setLogoutError(false);
    try {
      await logout();
      clearToken();
      localStorage.removeItem("username");
      router.replace("/login");
    } catch {
      setSigningOut(false);
      setLogoutError(true);
    }
  };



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
      <header className="sky-bar sticky top-3 z-30 flex items-center justify-between gap-2 px-2 sm:px-4">
        {/* Left: Mobile Menu Button + Search Trigger */}
        <div className="flex items-center gap-2 flex-1 min-w-0 max-w-md">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="lg:hidden p-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 hover:text-slate-950"
            aria-label="Open navigation menu"
          >
            <Menu size={18} />
          </button>

          <button
            type="button"
            aria-label="Search tasks and memories"
            onClick={triggerCommandPalette}
            className="flex items-center justify-between gap-3 min-w-0 w-full rounded-full px-3.5 py-2 bg-slate-50 hover:bg-sky-50 border border-slate-200 hover:border-sky-400 transition-colors text-left"
          >
            <span className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-600 truncate">
              <Search className="w-4 h-4 text-sky-800 shrink-0" />
              <span className="truncate">Search tasks and memories</span>
            </span>
            <kbd className="hidden sm:inline-block text-[11px] font-mono px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600 shrink-0">
              Ctrl K
            </kbd>
          </button>
        </div>

        {/* Right side actions */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <ThemeToggle/>
          {/* Live Notifications Popover */}
          <div ref={bellRef} className="relative">
            <button
              type="button"
              onClick={() => setBellOpen((o) => !o)}
              className="relative p-2.5 rounded-xl hover:bg-slate-100 transition-colors group"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4 text-slate-600 group-hover:text-slate-950 transition-colors" />

            </button>

            <>
              {bellOpen && (
                <div
                  className="absolute -right-24 sm:right-0 mt-2 w-[min(20rem,88vw)] rounded-2xl sky-panel border border-slate-200 overflow-hidden shadow-lg z-40"
                >
                  <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-950">
                      Recent Extractions
                    </span>
                    <Link
                      href="/dashboard/activity"
                      className="text-[11px] font-mono text-sky-800 hover:underline"
                    >
                      View all
                    </Link>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-200">
                    {recentItems.length === 0 ? (
                      <p className="px-4 py-8 text-center text-xs text-slate-600">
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
                          className="flex items-start gap-3 px-4 py-3 hover:bg-slate-100 transition-colors"
                        >
                          <div className="mt-0.5 w-6 h-6 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                            {item.type === "memory" ? (
                              <Brain size={12} className="text-sky-800" />
                            ) : (
                              <CheckSquare size={12} className="text-amber-800" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium text-slate-800 line-clamp-2">
                              {item.text
                                .replace(/^\[From [^\]]+\]\s*/i, "")
                                .replace(/^\[[A-Z_]+\]\s*/, "")}
                            </p>
                            <span className="text-[11px] font-mono uppercase text-slate-600">
                              {item.type} · {item.source}
                            </span>
                          </div>
                        </Link>
                      ))
                    )}
                  </div>
                </div>
              )}
            </>
          </div>

          <button
            type="button"
            disabled={signingOut}
            onClick={handleLogout}
            className="p-2.5 rounded-xl hover:bg-slate-100 transition-colors group"
            aria-label="Logout"
            title="Sign out"
          >
            <LogOut className="w-4 h-4 text-slate-600 group-hover:text-rose-800 transition-colors" />
          </button>

          <div className="hidden sm:block h-5 w-px mx-1 bg-slate-100" />

          <Link
            href="/dashboard/settings"
            className="flex items-center gap-3 hover:opacity-90 transition-opacity"
          >
            <div className="text-right hidden sm:block">
              <p className="max-w-40 truncate text-sm font-semibold leading-none text-slate-950">
                {username}
              </p>
              <p className="text-[11px] font-mono uppercase tracking-[0.16em] mt-1.5 text-emerald-800">
                My account
              </p>
            </div>
            <div className="w-9 h-9 rounded-xl flex items-center justify-center text-xs font-mono font-bold bg-sky-100 border border-slate-200 text-slate-950">
              {initials}
            </div>
          </Link>
        </div>
        {logoutError && <p role="alert" className="absolute top-full right-0 mt-2 sky-panel p-3 rounded-xl text-sm text-rose-800">
          Could not sign out. Check your connection and retry.
        </p>}
      </header>

      {/* Mobile Slide-Over Navigation Drawer */}
      <>
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-50 lg:hidden bg-slate-950/35 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          >
            <aside
              onClick={(e) => e.stopPropagation()}
              className="w-72 h-full bg-white border-r border-slate-200 flex flex-col"
            >
              <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
                <span className="sky-brand">
                  <Mark/> TwinLabs
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-2 rounded-lg text-slate-600 hover:text-slate-950"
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
                          ? "sky-action border border-transparent"
                          : "text-slate-600 hover:text-slate-950 hover:bg-slate-100"
                      }`}
                    >
                      <item.icon
                        size={16}
                        className={isActive ? "text-white" : "text-slate-600"}
                      />
                      {item.label}
                    </Link>
                  );
                })}
              </nav>
            </aside>
          </div>
        )}
      </>
    </>
  );
}
