"use client";

import Link from "next/link";
import Mark from "@/components/TwinMark";
import { usePathname } from "next/navigation";
import {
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
    <aside className="sky-sidebar hidden lg:block">
      <Link href="/dashboard" className="sky-brand">
        <Mark/>TwinLabs
      </Link>
      <nav aria-label="Workspace">
        {DASHBOARD_NAV_ITEMS.map(({href, label, icon: Icon}) => (
          <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined} prefetch={false}>
            <Icon size={18} strokeWidth={1.8}/>{label}
          </Link>
        ))}
      </nav>
    </aside>
  );
}
