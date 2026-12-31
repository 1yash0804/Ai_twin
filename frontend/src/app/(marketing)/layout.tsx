import Link from "next/link";
import { Layers2 } from "lucide-react";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#111118] text-[#f8f7f3] selection:bg-indigo-400/35">
      <header className="max-w-6xl mx-auto px-5 sm:px-8 h-20 flex items-center justify-between">
        <Link href="/" className="inline-flex items-center gap-2 text-xl font-semibold tracking-tight">
          <Layers2 className="text-[#c8bfff]" size={26}/>TwinLabs
        </Link>
        <nav className="hidden md:flex gap-8 text-sm text-zinc-300">
          <a href="#how-it-works" className="hover:text-white">How it works</a>
          <a href="#vault" className="hover:text-white">Privacy</a>
        </nav>
        <div className="flex items-center gap-4 text-sm">
          <Link href="/login">Log in</Link>
          <Link href="/signup" className="rounded-full border border-white/25 px-4 py-2 hover:bg-white/10">Get started</Link>
        </div>
      </header>
      <main>{children}</main>
      <footer className="max-w-6xl mx-auto px-5 sm:px-8 py-8 flex justify-between text-sm text-zinc-400">
        <span>TwinLabs</span><Link href="/login">Open your workspace &rarr;</Link>
      </footer>
    </div>
  );
}
