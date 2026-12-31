"use client";
import { useRef, useState } from "react";
import { Play, X, CircleCheck, Brain, PenLine, ArrowRight, Check, Send, Clock3 } from "lucide-react";

export function WatchDemo() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [show, setShow] = useState(false);
  return <>
    <button className="inline-flex gap-3 items-center text-sm font-semibold hover:text-violet-200" onClick={() => { setShow(true); dialog.current?.showModal(); }}>
      <span className="border border-white/25 bg-white/5 rounded-full p-3"><Play size={14} fill="currentColor"/></span> Watch 30s demo
    </button>
    <dialog ref={dialog} onClose={()=>setShow(false)} aria-label="TwinLabs product demo" className="m-auto bg-[#13141f] rounded-2xl p-3 w-[min(92vw,900px)] backdrop:bg-black/85">
      <button aria-label="Close demo" onClick={()=>dialog.current?.close()} className="ml-auto block p-2 text-white"><X size={21}/></button>
      {show && <video src="/videos/twinlabs-intro-30s.mp4" controls autoPlay playsInline className="w-full max-h-[75vh]"/>}
    </dialog>
  </>;
}

const tour = [
  {label:"Tasks", icon:CircleCheck, message:"I will share the final deck with you tomorrow at 10 AM.", title:"Share the final deck", text:"Tomorrow at 10 AM", detail:"Review the deadline and mark the task done when you finish."},
  {label:"Memories", icon:Brain, message:"For future updates, I prefer a two-minute video over a call.", title:"Riya prefers short video updates", text:"Saved preference", detail:"Keep track of the small details that make a follow-up personal."},
  {label:"Drafts", icon:PenLine, message:"Can you send me a quick update on the new designs?", title:"Suggested reply", text:"Sure, I’ll send a quick video with the latest designs.", detail:"Read the draft and make it sound like you before sharing it."}
];

export default function ProductTour() {
  const [index,setIndex] = useState(0);
  const [done,setDone] = useState(false);
  const item = tour[index];
  return (
    <section id="product" className="tour site-wrap">
      <div className="flex flex-wrap justify-between items-end gap-6 mb-9">
        <div><p className="eyebrow">Product tour</p><h2>What your Twin picks up</h2></div>
        <div className="inline-flex p-1 rounded-full border border-white/10 bg-white/5">
          {tour.map((option,i)=><button key={option.label} aria-pressed={i===index} onClick={()=>setIndex(i)}
            className={"inline-flex items-center gap-2 rounded-full px-3 sm:px-5 py-3 text-xs sm:text-sm font-medium " + (index===i ? "bg-[#e1dcff] text-[#20193b]" : "text-zinc-300 hover:text-white")}>
            <option.icon className="hidden sm:block" size={16}/>{option.label}
          </button>)}
        </div>
      </div>
      <div className="tour-stage" aria-live="polite">
        <div className="window">
          <div className="flex items-center gap-3 border-b border-white/10 pb-4 text-sm font-medium">
            <span className="bg-sky-500/20 text-sky-300 rounded-full p-2"><Send size={18}/></span>Project team
          </div>
          <div className="mt-6 rounded-2xl rounded-tl-sm bg-[#303346] px-5 py-4 leading-relaxed">
            <span className="text-sky-300 text-xs block mb-1 font-semibold">{index===0 ? "You" : "Riya"}</span>{item.message}
          </div>
        </div>
        <ArrowRight className="tour-arrow text-[#c9bcff]" size={28}/>
        <div className="window result">
          <div className="flex gap-2 items-center text-sm font-medium text-[#cebcff]"><item.icon size={19}/> TwinLabs &middot; {item.label}</div>
          <div className="my-5">
            <h3 className={"text-xl font-semibold " + (done && index===0 ? "line-through opacity-60" : "")}>{item.title}</h3>
            <p className="mt-2 flex items-center gap-2 text-[#dfd9fa]">{index===0 && <Clock3 size={15}/>}{item.text}</p>
          </div>
          {index===0 ? <button onClick={()=>setDone(!done)} className="inline-flex items-center gap-2 text-emerald-300 text-sm"><Check size={16}/>{done ? "Done ? Undo" : "Mark done"}</button> : <span className="text-xs text-zinc-400">Example from Project team</span>}
        </div>
      </div>
      <p className="text-center text-zinc-400 mt-5">{item.detail}</p>
    </section>
  );
}
