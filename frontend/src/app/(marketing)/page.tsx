import Link from "next/link";
import { ArrowRight, LockKeyhole } from "lucide-react";
import ChatExample from "@/components/marketing/ChatExample";

export default function MarketingPage() {
  return (
    <>
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <section className="grid lg:grid-cols-[1fr_0.95fr] items-center gap-12 lg:gap-16 pt-12 pb-16 lg:py-24">
          <div>
            <p className="flex gap-2 items-center text-sm text-[#c8bfff] font-medium mb-6">
              <span className="w-7 h-px bg-current"/> For Telegram and WhatsApp
            </p>
            <h1 className="text-[clamp(2.75rem,5.45vw,4.75rem)] font-semibold tracking-[-0.065em] leading-[1.04]">
              Keep track of<br/>what you <em className="font-serif font-normal text-[#c8bfff]">promised.</em>
            </h1>
            <p className="mt-6 max-w-md text-lg text-zinc-300 leading-relaxed">
              TwinLabs turns messages from the chats you choose into tasks, deadlines and notes. Open one list to see what needs your attention.
            </p>
            <div className="mt-8 flex items-center flex-wrap gap-5">
              <Link href="/signup" className="inline-flex items-center gap-3 rounded-full bg-[#d2caff] hover:bg-[#e3ddff] text-[#211945] font-semibold px-6 py-3.5">
                Create your account <ArrowRight size={17}/>
              </Link>
              <a href="#how-it-works" className="text-sm text-zinc-300 underline underline-offset-4">How it works</a>
            </div>
          </div>
          <ChatExample/>
        </section>
        <section id="how-it-works" className="border-t border-white/15 py-14">
          <h2 className="text-3xl tracking-tight font-semibold">From chat to checklist</h2>
          <ol className="grid md:grid-cols-3 gap-8 mt-9">
            {[
              ["Choose a chat", "Add the bot to a Telegram group, or link a personal account and choose which chats to include."],
              ["Write as usual", "Mention a deadline in English or Hinglish. TwinLabs looks for tasks and details worth remembering."],
              ["Review your list", "Check the deadline, approve uncertain tasks and mark work done. Ask Twin when you need more context."]
            ].map(([title, text], index) => (
              <li key={title} className="flex gap-4">
                <span className="rounded-full shrink-0 h-8 w-8 grid place-items-center bg-[#28243d] text-sm text-[#c8bfff]">{index+1}</span>
                <div><h3 className="font-medium text-lg">{title}</h3><p className="mt-2 text-zinc-400 leading-relaxed">{text}</p></div>
              </li>
            ))}
          </ol>
        </section>
        <section id="vault" className="rounded-2xl bg-white/5 p-6 sm:p-8 flex gap-4">
          <LockKeyhole className="shrink-0 text-[#c8bfff]"/>
          <div>
            <h2 className="font-semibold">Choose what you share</h2>
            <p className="text-zinc-300 mt-2 max-w-3xl leading-relaxed">Enabled messages can be processed by external AI services. Get permission before adding a group. You can pause a chat in Connections and manage encrypted storage in Settings.</p>
          </div>
        </section>
      </div>
    </>
  );
}
