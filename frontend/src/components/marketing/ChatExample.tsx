"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUpRight, Check, Clock3, MessageCircle, Play } from "lucide-react";
import { loginDemo } from "@/lib/api";
import { saveToken } from "@/lib/auth";

const examples = [
  { tab: "English", message: "I’ll send the project report tomorrow by 5 PM.", task: "Send the project report", due: "Tomorrow, 5 PM" },
  { tab: "Hinglish", message: "Kal subah 10 baje client ko presentation bhej dunga.", task: "Send the client presentation", due: "Tomorrow, 10 AM" },
];

export default function ChatExample() {
  const [index, setIndex] = useState(0);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [video, setVideo] = useState(false);
  const router = useRouter();
  const example = examples[index];

  async function demo() {
    setBusy(true);
    setError(false);
    try {
      const session = await loginDemo();
      saveToken(session.access_token);
      localStorage.setItem("username", session.username);
      router.push("/dashboard");
    } catch {
      setError(true);
      setBusy(false);
    }
  }

  return (
    <section id="sandbox" className="min-w-0 rounded-[28px] bg-[#edeafc] text-[#252139] p-5 sm:p-8">
      <div className="flex justify-between items-center flex-wrap gap-3">
        <span className="font-semibold text-sm">Example chat</span>
        <div className="flex rounded-full p-1 bg-[#ded9f3] text-xs">
          {examples.map((ex,i)=><button key={ex.tab} aria-pressed={index===i} onClick={()=>{setIndex(i);setDone(false);}}
            className={"rounded-full px-3 py-2 font-medium " + (index===i ? "bg-white shadow-sm" : "")}>{ex.tab}</button>)}
        </div>
      </div>
      <div className="mt-8 flex gap-3 items-start">
        <span className="rounded-full bg-[#6552ab] text-white w-10 h-10 shrink-0 grid place-items-center"><MessageCircle size={20}/></span>
        <div className="bg-white rounded-2xl rounded-tl-sm px-5 py-4 mr-2">
          <p className="text-xs font-semibold text-[#6552ab] mb-1">You &middot; Project team</p>
          <p className="leading-relaxed">{example.message}</p>
        </div>
      </div>
      <div className="flex items-center gap-2 my-5 pl-3 text-xs font-medium text-[#625583]"><ArrowDown size={17}/> TwinLabs adds a task</div>
      <button aria-pressed={done} onClick={()=>setDone(!done)} className="flex w-full items-center gap-4 p-5 text-left rounded-2xl bg-[#242034] text-white shadow-lg hover:bg-[#302a48]">
        <span className={"border rounded-full w-6 h-6 shrink-0 grid place-items-center "+(done ? "bg-[#bce9d0] text-black":"border-white/60")}>{done && <Check size={16}/>}</span>
        <span><span className={done ? "line-through text-zinc-400" : "font-medium"}>{example.task}</span>
          <span className="flex items-center gap-1.5 mt-2 text-xs text-[#d4caff]"><Clock3 size={13}/>{done ? "Done. Tap to undo" : example.due}</span>
        </span>
      </button>
      <div className="flex flex-wrap gap-4 justify-between items-center mt-8 text-sm">
        <button disabled={busy} onClick={demo} className="inline-flex gap-1 items-center font-semibold hover:underline">{busy ? "Opening..." : "Try a demo account"}<ArrowUpRight size={16}/></button>
        <button className="inline-flex gap-2 items-center" aria-expanded={video} onClick={()=>setVideo(!video)}><Play size={14}/>{video ? "Close video" : "Watch 30s demo"}</button>
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-red-800">Demo unavailable. Please try again.</p>}
      {video && <video controls autoPlay playsInline className="mt-4 w-full rounded-xl" src="/videos/twinlabs-intro-30s.mp4"/>}
    </section>
  );
}
