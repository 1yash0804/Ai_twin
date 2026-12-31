import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "./landing.css";

function Mark() {
  return <svg viewBox="0 0 24 20" width="29" height="25" fill="currentColor" aria-hidden="true">
    <path d="M2 1h13v2h2v8h-2v2H8v2H6v2H4v-4H2v-2H0V3h2zM19 6h3v2h2v8h-2v4h-2v-2h-2v-2h-8v-1h7v-2h2z"/>
    <path fill="white" d="M4 6h2v2H4zm4 0h2v2H8zm4 0h2v2h-2z"/>
  </svg>;
}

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
          <Link href="/login">Log in</Link>
          <Link className="ink" href="/signup">Get started <ArrowUpRight size={18}/></Link>
        </div>
      </header>
      <main>{children}</main>
      <footer className="sky-width"><a className="brand" href="#top"><Mark/>TwinLabs</a><Link href="/login">Log in</Link><a href="#top">Back to top &uarr;</a></footer>
    </div>
  );
}
