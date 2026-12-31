"use client";

import { motion } from "framer-motion";
import { Check, GraduationCap, Rocket, Store } from "lucide-react";
import { SpotlightCard } from "./SpotlightCard";

const SEGMENTS = [
  {
    title: "Students & Club Leads",
    icon: GraduationCap,
    accent: "text-indigo-400 bg-indigo-500/15 border-indigo-400/30",
    desc: "Never miss an assignment deadline, lab update, or club announcement buried across 20+ class groups.",
    points: [
      "Extracts exam & project due dates automatically",
      "Transcribes long lecture & peer voice notes",
      "Keeps every class commitment in one board",
    ],
  },
  {
    title: "Founders & Builders",
    icon: Rocket,
    accent: "text-violet-400 bg-violet-500/15 border-violet-400/30",
    desc: "Turn fast-moving co-founder threads, investor DMs, and user feedback into crisp daily execution.",
    points: [
      "Captures investor & hiring follow-ups instantly",
      "Remembers stakeholder preferences automatically",
      "Drafts replies in your exact voice via LoRA",
    ],
  },
  {
    title: "Small Business Owners",
    icon: Store,
    accent: "text-emerald-400 bg-emerald-500/15 border-emerald-400/30",
    desc: "Manage client orders, invoices, and suppliers over WhatsApp and Telegram without dropping a lead.",
    points: [
      "Extracts orders & invoice deadlines from voice notes",
      "Daily digest so zero customers are forgotten",
      "Local-First Vault keeps client data private",
    ],
  },
];

export default function WhoFor() {
  return (
    <section id="use-cases" className="py-16 lg:py-20">
      <div className="max-w-6xl mx-auto px-6 space-y-10">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.4, ease: "easeOut" }}
          className="flex flex-col md:flex-row md:items-end justify-between gap-4"
        >
          <div className="space-y-2">
            <p className="text-xs font-mono uppercase tracking-[0.2em] text-indigo-400">
              Built For
            </p>
            <h2 className="text-3xl lg:text-4xl font-semibold tracking-tight text-white">
              Designed for people who live in chat.
            </h2>
          </div>
          <p className="text-sm text-zinc-400 max-w-sm">
            One-click Telegram &amp; WhatsApp setup. Zero behavior change required.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {SEGMENTS.map((seg, i) => (
            <motion.div
              key={seg.title}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: i * 0.06, ease: "easeOut" }}
            >
              <SpotlightCard className="p-6 h-full">
                <div className="flex flex-col h-full gap-5">
                  <div
                    className={`w-10 h-10 rounded-xl border flex items-center justify-center ${seg.accent}`}
                  >
                    <seg.icon size={18} />
                  </div>
                  <div className="space-y-2">
                    <h3 className="text-base font-semibold tracking-tight text-white">
                      {seg.title}
                    </h3>
                    <p className="text-xs text-zinc-400 leading-relaxed">
                      {seg.desc}
                    </p>
                  </div>
                  <ul className="space-y-2 mt-auto pt-4 border-t border-white/10">
                    {seg.points.map((pt) => (
                      <li
                        key={pt}
                        className="flex items-start gap-2 text-xs text-zinc-300"
                      >
                        <Check
                          size={13}
                          className="text-emerald-400 shrink-0 mt-0.5"
                          strokeWidth={2.5}
                        />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </SpotlightCard>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
