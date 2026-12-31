import { Send, CheckCircle2, Clock3, MessageCircle, Sparkles } from "lucide-react";

export default function TwinOrbit() {
  return (
    <div className="orbit" aria-label="Example of a Telegram message becoming a task">
      <svg viewBox="-300 -300 600 600" aria-hidden="true" className="orbit-art">
        <defs>
          <linearGradient id="silk" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#76edff"/><stop offset=".3" stopColor="#7684fe"/>
            <stop offset=".61" stopColor="#cf97ff"/><stop offset="1" stopColor="#ffcef0"/>
          </linearGradient>
          <radialGradient id="bloom">
            <stop stopColor="#9277ff" stopOpacity=".55"/><stop offset="1" stopColor="#3b2dd8" stopOpacity="0"/>
          </radialGradient>
          <path id="ribbon" d="M-181 0 C-181 -150 124 -246 179 -58 S-142 270 -181 0 Z"/>
        </defs>
        <circle r="296" fill="url(#bloom)"/>
        <g fill="none" stroke="#b8adff" strokeOpacity=".25">
          <circle r="260" strokeDasharray="2 7"/><circle r="231"/>
          <ellipse rx="293" ry="121" transform="rotate(-35)"/>
        </g>
        <g className="silk" fill="none" stroke="url(#silk)" strokeWidth="1.2">
          {Array.from({length: 76}, (_,i) => (
            <use key={i} href="#ribbon" transform={"rotate(" + (i*4.74) + ") scale(1 " + (0.68 + 0.26 * Math.sin(i*Math.PI/19)).toFixed(4) + ")"} strokeOpacity=".77"/>
          ))}
        </g>
        <g fill="#e2daff">
          <circle cx="-231" cy="0" r="4"/><circle cx="213" cy="-90" r="4"/>
          <circle cy="260" r="3"/><circle cx="-156" cy="208" r="3"/>
        </g>
      </svg>
      <span className="star-core"><Sparkles size={34}/></span>
      <div className="orbit-card incoming">
        <div className="flex gap-2 items-center text-sky-300 text-xs font-semibold"><Send size={14}/> Telegram <span className="text-zinc-400 font-normal ml-auto">Design team</span></div>
        <p className="mt-2">I&#39;ll share the mockups by 5 today.</p>
      </div>
      <span className="orbit-badge"><MessageCircle size={25}/></span>
      <div className="orbit-card outgoing">
        <div className="flex items-center gap-2 text-emerald-300 text-xs font-medium"><CheckCircle2 size={15}/> Task captured</div>
        <p className="mt-2 font-semibold">Share the mockups</p>
        <div className="mt-1 flex items-center gap-1.5 text-xs text-[#efc6a3]"><Clock3 size={13}/>Today, 5 PM</div>
      </div>
    </div>
  );
}
