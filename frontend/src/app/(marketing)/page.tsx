import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import ChatExample from "@/components/marketing/ChatExample";
import SkyGallery from "@/components/marketing/SkyGallery";

export default function MarketingPage() {
  return (
    <>
      <section className="sky">
        <div className="clouds" aria-hidden="true"/>
        <div className="sky-title">
          <h1>Your chats,<br/>remembered.</h1>
          <p>TwinLabs turns Telegram and WhatsApp conversations into tasks, saves details worth remembering and drafts replies for you to review.</p>
        </div>
      </section>
      <SkyGallery/>
      <section id="sandbox" className="sky-width sky-play">
        <div>
          <p className="caption">01 &nbsp; / &nbsp; Playground</p>
          <h2>Say it your way.</h2>
          <p>Try the same idea in English or Hinglish. Switch languages, check the deadline, then tap the task to mark it done.</p>
          <p>Use the demo account to explore with sample chats before linking your own.</p>
        </div>
        <ChatExample/>
      </section>
      <section className="sky-width guide" id="how-it-works">
        <div><p className="caption">02 &nbsp; / &nbsp; Getting started</p><h2>Good to know.</h2></div>
        <div>
          <details open><summary>How do I connect a group?</summary>
            <p>Open Connections and choose Link Telegram bot. Tap Start in Telegram, then return to TwinLabs and select a group. Make sure everyone agrees before adding the bot.</p>
          </details>
          <details><summary>Can I choose individual chats?</summary>
            <p>Yes. In Connections, open Personal Telegram &amp; WhatsApp and link your account. Chat names sync first. Turn on only the conversations you want processed.</p>
          </details>
          <details id="vault"><summary>Who processes my messages?</summary>
            <p>Messages from enabled chats can go to external AI services. Pause chats in Connections and manage encrypted storage in Settings.</p>
          </details>
          <details><summary>Where do I find my tasks?</summary>
            <p>Open your Inbox to check new tasks and deadlines. Go to Tasks to approve uncertain items or see work you have finished.</p>
          </details>
        </div>
      </section>
      <section className="sky-end">
        <h2>Start with one chat.</h2>
        <Link className="ink" href="/signup">Create your Twin <ArrowUpRight size={19}/></Link>
      </section>
    </>
  );
}
