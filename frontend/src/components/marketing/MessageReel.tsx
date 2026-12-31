"use client";

import { useState } from "react";
import { ArrowRight, ArrowLeft, Send, MessageCircle, Mic, Sparkles } from "lucide-react";

const messages = [
  {source:"Telegram", icon:Send, text:"Kal 5 baje tak report bhej dunga.", label:"Task", result:"Send the report tomorrow by 5"},
  {source:"WhatsApp", icon:MessageCircle, text:"Riya likes the weekly numbers in a spreadsheet.", label:"Memory", result:"Riya prefers spreadsheets for weekly reports"},
  {source:"Voice note", icon:Mic, text:"Can we move our catch-up to Friday?", label:"Reply draft", result:"Friday works for me. What time suits you?"}
];

export default function MessageReel() {
  const [index,setIndex] = useState(0);
  const item = messages[index];
  return (
    <div className="site-wrap reel" role="region" aria-label="Sample messages">
      <div className="controls">
        <button aria-label="Previous example" onClick={()=>setIndex((index+messages.length-1)%messages.length)}><ArrowLeft size={16}/></button>
        <span>0{index+1} / 0{messages.length}</span>
        <button aria-label="Next example" onClick={()=>setIndex((index+1)%messages.length)}><ArrowRight size={16}/></button>
      </div>
      <div className="exchange" aria-live="polite">
        <div key={index} className="snippet">
          <div><item.icon size={14}/>{item.source} example</div>
          <p>&ldquo;{item.text}&rdquo;</p>
        </div>
        <div className="beam" aria-hidden="true"><Sparkles size={19}/></div>
        <div key={"response"+index} className="snippet response">
          <div>{item.label}</div>
          <p>{item.result}</p>
        </div>
      </div>
    </div>
  );
}
