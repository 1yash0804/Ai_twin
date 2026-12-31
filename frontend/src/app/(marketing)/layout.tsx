import Link from "next/link";
import { Layers2, ArrowUpRight } from "lucide-react";
import "./landing.css";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="landing min-h-screen text-[#faf9ff] selection:bg-indigo-400/35">
      <header className="site-wrap flex h-20 relative z-10 items-center justify-between gap-3">
        <Link href="/" className="inline-flex items-center gap-2 text-xl font-semibold tracking-tight">
          <Layers2 className="text-[#ffae88]" size={27}/>TwinLabs
        </Link>
        <nav className="hidden lg:flex gap-9 text-sm text-zinc-300">
          <a href="#product">Product tour</a>
          <a href="#sandbox">Try it</a>
          <a href="#how-it-works">How it works</a>
          <a href="#vault">Privacy</a>
        </nav>
        <div className="flex items-center gap-3 sm:gap-6 text-sm font-medium">
          <Link href="/login">Log in</Link>
          <Link href="/signup" className="inline-flex items-center gap-2 rounded-full border border-white/40 bg-black/25 backdrop-blur-md px-3 sm:px-5 py-2.5 hover:bg-white/10">Get started<ArrowUpRight size={15} className="hidden sm:block"/></Link>
        </div>
      </header>
      <main>{children}</main>
      <footer className="site-wrap py-8 flex flex-wrap gap-5 justify-between text-sm text-zinc-400">
        <span className="flex gap-2 items-center text-white font-semibold"><Layers2 size={18}/> TwinLabs</span>
        <a href="#product">Product tour</a><a href="#vault">Privacy</a><Link href="/login">Open workspace &rarr;</Link>
      </footer>
    </div>
  );
}
