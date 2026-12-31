"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, Play, X } from "lucide-react";

const examples = [
  { title: "Catch a deadline", kind: "Tasks", message: "I?ll send the mockups on Friday by 5 PM.", result: "Send the mockups", description: "Friday at 5 PM", style: "calendar" },
  { title: "Remember a detail", kind: "Memories", message: "Can you share weekly reports as spreadsheets? Easier to compare.", result: "Riya prefers spreadsheets", description: "For weekly reports", style: "memo" },
  { title: "Find the words", kind: "Drafts", message: "How are the new designs coming along?", result: "Nearly there! I?ll share the mockups by 5 on Friday.", description: "Draft for review", style: "letter" },
];

function Artwork({index}:{index:number}) {
  if (index===0) return <div className="tear-sheet">
    <span>Friday</span><strong>12</strong><small>Send mockups &middot; 5 PM</small>
  </div>;
  if (index===1) return <div className="pixel-file">
    <svg viewBox="0 0 40 32" aria-hidden="true">
      <path fill="#111" d="M2 0h14v2h2v2h20v2h2v24h-2v2H2v-2H0V2h2z"/>
      <path fill="#ffd444" d="M2 2h13v2h2v2h21v24H2z"/>
      <path fill="#fff" d="M6 8h28v14H6z"/>
      <path fill="#111" d="M0 11h40v2H0z"/>
      <path fill="#ffeb70" d="M2 13h36v17H2z"/>
      <path fill="#111" d="M14 17h2v4h-2zm10 0h2v4h-2zm-10 6h2v2h-2zm10 0h2v2h-2zm-8 2h8v2h-8z"/>
    </svg>
  </div>;
  return <div className="envelope"><span>Hey Riya,</span><b/></div>;
}

export default function SkyGallery() {
  const [index, setIndex] = useState(0);
  const [video, setVideo] = useState(false);
  const [done, setDone] = useState(false);
  const modal = useRef<HTMLDialogElement>(null);
  const item = examples[index];
  useEffect(()=>{
    const surface = document.getElementById("top");
    const hero = surface?.querySelector<HTMLElement>(".sky");
    if (!hero || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    function move(e: PointerEvent) {
      if(e.pointerType !== "mouse") return;
      hero?.style.setProperty("--x", (e.clientX / window.innerWidth - .5)*26 + "px");
      hero?.style.setProperty("--y", (e.clientY / window.innerHeight - .5)*20 + "px");
    }
    hero.addEventListener("pointermove",move);
    return () => hero.removeEventListener("pointermove",move);
  },[]);
  return (
    <section className="sky-width gallery" id="product" aria-label="Interactive product tour">
      <div className="posters">
        {examples.map((ex,i) => <button className="poster" key={ex.kind} aria-haspopup="dialog"
          onClick={()=>{setIndex(i);setVideo(false);modal.current?.showModal();}}>
          <div className={"print "+ex.style}><Artwork index={i}/><span className="jump"><ArrowUpRight size={18}/></span></div>
          <span className="poster-label"><strong>{ex.title}</strong><span>{ex.kind}</span></span>
        </button>)}
      </div>
      <div className="tour-links">
        <a href="#sandbox">Try a sample chat &darr;</a>
        <button onClick={()=>{setVideo(true);modal.current?.showModal();}}><Play size={14} fill="currentColor"/> Watch 30s demo</button>
      </div>
      <dialog className="example-modal" ref={modal} aria-label={video ? "TwinLabs video" : "Sample conversation"} onClose={()=>setVideo(false)}>
        <button className="dismiss" aria-label="Close" onClick={()=>modal.current?.close()}><X size={20}/></button>
        {video ? <video src="/videos/twinlabs-intro-30s.mp4" controls autoPlay playsInline/> :
          <div className="sample-content">
            <div aria-live="polite" key={item.kind}>
              <p className="caption">0{index+1} / 03 &nbsp; {item.kind}</p>
              <h2>{item.title}</h2>
              <p className="bubble">{item.message}</p>
              <div className="saved-example">
                <p className={index===0 && done ? "line-through" : ""}>{item.result}</p>
                <small>{item.description}</small>
                {!index && <button onClick={()=>setDone(!done)}><Check size={16}/>{done ? "Done ? Undo" : "Mark done"}</button>}
              </div>
            </div>
            <div className="tour-links">
              <button onClick={()=>setIndex((index+2)%3)}><ArrowLeft size={17}/> Previous</button>
              <button onClick={()=>setIndex((index+1)%3)}>Next <ArrowRight size={17}/></button>
            </div>
          </div>}
      </dialog>
    </section>
  );
}
