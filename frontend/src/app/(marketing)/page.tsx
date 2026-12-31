import Link from "next/link";
import { ArrowRight, LockKeyhole, Send, MessageCircle, Mic, Languages, ListChecks, Link2, MessageSquareText, ShieldCheck } from "lucide-react";
import ChatExample from "@/components/marketing/ChatExample";
import TwinOrbit from "@/components/marketing/TwinOrbit";
import ProductTour, { WatchDemo } from "@/components/marketing/ProductTour";

const steps = [
  {icon:Link2, title:"Choose a chat", text:"Add the bot to a Telegram group, or link your personal account and select the chats you want to include."},
  {icon:MessageSquareText, title:"Talk as usual", text:"Make plans in English or Hinglish. TwinLabs looks for promises, deadlines and details as messages arrive."},
  {icon:ListChecks, title:"Open your inbox", text:"Review what was saved, check the due dates and tick off completed work. Ask Twin when you need more context."}
];

export default function MarketingPage() {
  return (
    <>
      <section className="hero site-wrap">
        <div className="hero-copy">
          <p className="inline-flex gap-2.5 items-center rounded-full border border-violet-300/20 bg-violet-300/5 px-4 py-2 text-xs font-medium text-[#d0c8ff]">
            <span className="w-2 h-2 rounded-full bg-[#ac98ff] shadow-[0_0_12px_#bdaaff]"/> AI assistant for Telegram &amp; WhatsApp
          </p>
          <h1>A second brain<br/><span>for your chats.</span></h1>
          <p className="text-zinc-300 text-lg leading-relaxed max-w-[29rem]">
            Turn everyday conversations into a personal inbox of tasks, deadlines and memories. Get a draft reply when you need one.
          </p>
          <div className="mt-8 flex items-center flex-wrap gap-5 sm:gap-7">
            <Link href="/signup" className="primary">Create your Twin <ArrowRight size={18}/></Link>
            <WatchDemo/>
          </div>
          <a className="inline-block mt-6 text-sm text-violet-200 hover:underline underline-offset-4" href="#sandbox">Try a sample conversation &darr;</a>
        </div>
        <TwinOrbit/>
      </section>
      <div className="site-wrap">
        <div className="platforms">
          <span><Send className="text-sky-400"/>Telegram</span>
          <span><MessageCircle className="text-emerald-400"/>WhatsApp</span>
          <span><Mic className="text-pink-300"/>Voice notes</span>
          <span><Languages className="text-violet-300"/>English &amp; Hinglish</span>
        </div>
      </div>
      <ProductTour/>
      <div className="site-wrap">
        <section id="sandbox" className="playground">
          <div>
            <p className="eyebrow">Try it yourself</p>
            <h2>Same promise.<br/>Different words.</h2>
            <p className="mt-5 mb-8 text-zinc-300 text-lg leading-relaxed">Switch between English and Hinglish to see how a casual message becomes a task with a deadline.</p>
            <p className="text-sm text-zinc-400">These examples use sample messages. You can explore the demo without linking your own account.</p>
          </div>
          <ChatExample/>
        </section>
        <section id="how-it-works" className="py-20">
          <p className="eyebrow">How it works</p>
          <h2>From chat to checklist</h2>
          <ol className="grid md:grid-cols-3 gap-5 mt-10">
            {steps.map((step,i)=><li key={step.title} className="step">
              <div className="flex items-center justify-between mb-9"><step.icon size={28}/><span className="font-mono opacity-70">0{i+1}</span></div>
              <h3 className="text-xl font-semibold text-white">{step.title}</h3>
              <p className="mt-3 text-zinc-300 leading-relaxed">{step.text}</p>
            </li>)}
          </ol>
        </section>
        <section id="vault" className="flex flex-wrap sm:flex-nowrap gap-6 items-center pb-20">
          <ShieldCheck className="shrink-0 text-[#a3efd7]" size={46} strokeWidth={1.3}/>
          <div>
            <h3 className="font-semibold text-xl">You choose what to share</h3>
            <p className="text-zinc-400 mt-2 max-w-3xl leading-relaxed">Enabled messages can be processed by external AI services. Get permission before adding a group. Pause chats in Connections and manage encrypted storage in Settings.</p>
          </div>
          <LockKeyhole className="hidden lg:block text-zinc-500 ml-auto" size={24}/>
        </section>
      </div>
      <section className="closing">
        <h2>What did you promise today?</h2>
        <Link href="/signup" className="primary mt-8">Create your Twin <ArrowRight size={18}/></Link>
      </section>
    </>
  );
}
