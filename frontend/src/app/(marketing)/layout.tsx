import Link from "next/link";
import { ThemeToggle } from "@/components/ThemeProvider";
import { ArrowUpRight } from "lucide-react";
import Mark from "@/components/TwinMark";
import "./landing.css";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="twin-site" id="top">
      <header className="sky-nav sky-width">
        <nav aria-label="Main navigation">
          <Link href="/" className="brand"><Mark/>TwinLabs</Link>
          <a href="#product">Tour</a>
          <a href="#sandbox">Play</a>
          <a href="#vault">Privacy</a>
        </nav>
        <div className="sky-links">
          <ThemeToggle/>
          <Link href="/login">Log in</Link>
          <Link className="ink" href="/signup">Get started <ArrowUpRight size={18}/></Link>
        </div>
      </header>
      <main>{children}</main>
      <footer className="sky-width"><a className="brand" href="#top"><Mark/>TwinLabs</a><Link href="/login">Log in</Link><a href="#top">Back to top &uarr;</a></footer>
    </div>
  );
}
