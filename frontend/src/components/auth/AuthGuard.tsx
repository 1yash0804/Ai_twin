"use client";

import { getToken } from "@/lib/auth";
import { useRouter } from "next/navigation";
import { ReactNode, useEffect, useSyncExternalStore } from "react";

function subscribe(notify: () => void) {
  window.addEventListener("storage", notify);
  return () => window.removeEventListener("storage", notify);
}

export default function AuthGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const authorized = useSyncExternalStore(subscribe, () => Boolean(getToken()), () => false);

  useEffect(() => {
    if (!getToken()) router.replace("/login");
  }, [authorized, router]);

  if (!authorized) {
    return (
      <div className="min-h-screen sky-auth flex items-center justify-center p-8 text-sm font-semibold text-slate-800">
        Loading workspace...
      </div>
    );
  }

  return <>{children}</>;
}
