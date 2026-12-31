"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import {
  ArrowDown,
  ArrowRight,
  Check,
  Copy,
  Lock,
  MessageSquare,
  Play,
} from "lucide-react";
import { VideoModal } from "@/components/ui/VideoModal";

const TwinScene3D = dynamic(() => import("./TwinScene3D"), {
  ssr: false,
  loading: () => <div className="w-full h-full bg-[#070708]" />,
});

const MobileOrb = dynamic(() => import("../three/NeuralTwinOrb3D"), {
  ssr: false,
  loading: () => <div className="h-full w-full" />,
});

function InteractiveOutputCards() {
  const [taskDone, setTaskDone] = useState(false);
  const [showToast, setShowToast] = useState(false);
  const [showSourceChat, setShowSourceChat] = useState(false);
  const [copied, setCopied] = useState(false);

  const draftText =
    "On it — polishing the final slide now. I'll send Riya the deck + a 2-min Loom before 3pm Friday.";

  const handleToggleTask = () => {
    const next = !taskDone;
    setTaskDone(next);
    if (next) {
      setShowToast(true);
      setTimeout(() => setShowToast(false), 2000);
    }
  };

  const handleCopy = () => {
    navigator.clipboard?.writeText(draftText).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 w-full max-w-6xl mx-auto">
      {/* 1. TASK CARD */}
      <div className="group relative overflow-hidden rounded-2xl bg-[#11131A]/90 backdrop-blur-md border border-white/10 hover:border-amber-400/40 transition-all p-7 min-h-[260px] text-left flex flex-col justify-between gap-5">
        <div className="pointer-events-none absolute -inset-12 bg-[radial-gradient(circle_at_top,rgba(245,158,11,0.14),transparent_60%)] opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
        <div
          className={`absolute top-0 inset-x-0 h-[2px] transition-colors duration-300 ${
            taskDone ? "bg-emerald-400" : "bg-amber-400"
          }`}
        />

        <div className="relative z-10 flex items-center justify-between gap-2">
          <span className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#8E8E93]">
            Task
          </span>
          <span
            className={`text-[10px] font-mono font-semibold uppercase px-2.5 py-0.5 rounded-full border transition-colors ${
              taskDone
                ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/40"
                : "bg-amber-500/15 text-amber-300 border-amber-400/40"
            }`}
          >
            {taskDone ? "DONE" : "THU 11:59"}
          </span>
        </div>

        <button
          type="button"
          onClick={handleToggleTask}
          className="relative z-10 flex items-start gap-3.5 text-left"
        >
          <span
            className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-all ${
              taskDone
                ? "bg-emerald-500 border-emerald-500 text-[#070708]"
                : "border-white/30 group-hover:border-white"
            }`}
          >
            {taskDone && <Check size={12} strokeWidth={3} />}
          </span>
          <div className="space-y-1.5">
            <span
              className={`block text-base font-semibold leading-snug transition-colors ${
                taskDone ? "line-through text-[#8E8E93]" : "text-white"
              }`}
            >
              Submit CS-401 ML Report
            </span>
            <span className="block text-xs text-zinc-400 leading-relaxed">
              Include final ablation tables before Thursday midnight cutoff.
            </span>
          </div>
        </button>

        <div className="relative z-10 flex items-center justify-between text-[11px] font-mono text-[#8E8E93] pt-3 border-t border-white/[0.08]">
          <span>CS-401 Group · 96%</span>
          <AnimatePresence>
            {showToast && (
              <motion.span
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="text-emerald-400 font-semibold"
              >
                ✓ Completed
              </motion.span>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* 2. MEMORY CARD */}
      <div className="group relative overflow-hidden rounded-2xl bg-[#11131A]/90 backdrop-blur-md border border-white/10 hover:border-indigo-400/40 transition-all p-7 min-h-[260px] text-left flex flex-col justify-between gap-5">
        <div className="pointer-events-none absolute -inset-12 bg-[radial-gradient(circle_at_top,rgba(129,140,248,0.16),transparent_60%)] opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
        <div className="absolute top-0 inset-x-0 h-[2px] bg-indigo-400" />

        <div className="relative z-10 flex items-center justify-between gap-2">
          <span className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#8E8E93]">
            Memory
          </span>
          <span className="text-[10px] font-mono font-semibold uppercase px-2.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-400/35">
            Preference
          </span>
        </div>

        <div className="relative z-10 space-y-3">
          <p className="text-base font-semibold text-white leading-snug">
            Riya prefers 2-min Loom demos over calls.
          </p>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Automatically linked to <span className="text-zinc-200">Riya (Investor)</span> for future follow-ups.
          </p>

          <AnimatePresence initial={false}>
            {showSourceChat && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden"
              >
                <div className="rounded-xl bg-black/45 border border-white/10 p-3 text-xs text-zinc-300 leading-relaxed">
                  <span className="block text-[10px] font-mono text-indigo-300 mb-1">
                    Founder Chat · 3:30 PM
                  </span>
                  &ldquo;FYI Riya prefers 2-min Loom demos over live calls — send her a quick link.&rdquo;
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="relative z-10 flex items-center justify-between pt-3 border-t border-white/[0.08]">
          <span className="text-[11px] font-mono text-[#8E8E93]">Local IndexedDB</span>
          <button
            type="button"
            onClick={() => setShowSourceChat((s) => !s)}
            className="inline-flex items-center gap-1.5 text-[11px] font-mono text-indigo-300 hover:text-indigo-200 transition-colors"
          >
            <MessageSquare size={11} />
            {showSourceChat ? "Hide Source" : "View Source Chat"}
          </button>
        </div>
      </div>

      {/* 3. DRAFT REPLY CARD */}
      <div className="group relative overflow-hidden rounded-2xl bg-[#11131A]/90 backdrop-blur-md border border-white/10 hover:border-emerald-400/40 transition-all p-7 min-h-[260px] text-left flex flex-col justify-between gap-5">
        <div className="pointer-events-none absolute -inset-12 bg-[radial-gradient(circle_at_top,rgba(16,185,129,0.16),transparent_60%)] opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
        <div className="absolute top-0 inset-x-0 h-[2px] bg-emerald-400" />

        <div className="relative z-10 flex items-center justify-between gap-2">
          <span className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#8E8E93]">
            Draft Reply
          </span>
          <span className="text-[10px] font-mono font-semibold uppercase px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-400/35">
            LoRA Voice
          </span>
        </div>

        <p className="relative z-10 text-sm text-zinc-200 leading-relaxed">
          &ldquo;{draftText}&rdquo;
        </p>

        <div className="relative z-10 flex items-center justify-between pt-3 border-t border-white/[0.08]">
          <span className="text-[11px] font-mono text-[#8E8E93]">Draft-and-Approve</span>
          <button
            type="button"
            onClick={handleCopy}
            className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition-all ${
              copied
                ? "bg-emerald-500 text-[#070708]"
                : "bg-white text-[#070708] hover:bg-zinc-200"
            }`}
          >
            {copied ? (
              <>
                Copied <Check size={12} strokeWidth={3} />
              </>
            ) : (
              <>
                <Copy size={12} /> Copy Reply
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ScrollStage3D() {
  const [scene, setScene] = useState<"desktop" | "mobile" | null>(null);
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 48rem)");
    const update = () => setScene(wide.matches ? "desktop" : "mobile");
    const frame = requestAnimationFrame(update);
    wide.addEventListener("change", update);
    return () => {
      cancelAnimationFrame(frame);
      wide.removeEventListener("change", update);
    };
  }, []);
  const stageRef = useRef<HTMLDivElement>(null);
  const scrollProgressRef = useRef(0);
  const mouseRef = useRef({ x: 0, y: 0 });
  const [chapter, setChapter] = useState(0);
  const [demoOpen, setDemoOpen] = useState(false);

  const { scrollYProgress } = useScroll({
    target: stageRef,
    offset: ["start start", "end end"],
  });

  // Separate exit tracker for seamless dissolve into PostScrollSandbox
  const { scrollYProgress: exitProgress } = useScroll({
    target: stageRef,
    offset: ["end end", "end start"],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 115,
    damping: 24,
    mass: 0.35,
    restDelta: 0.0005,
  });

  const smoothExit = useSpring(exitProgress, {
    stiffness: 115,
    damping: 24,
    mass: 0.35,
    restDelta: 0.0005,
  });

  useEffect(() => {
    const unsubscribe = scrollYProgress.on("change", (v) => {
      scrollProgressRef.current = v;
      if (v < 0.22) setChapter(0);
      else if (v < 0.5) setChapter(1);
      else if (v < 0.8) setChapter(2);
      else setChapter(3);
    });
    return () => unsubscribe();
  }, [scrollYProgress]);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      mouseRef.current = {
        x: (e.clientX / window.innerWidth - 0.5) * 2,
        y: -(e.clientY / window.innerHeight - 0.5) * 2,
      };
    };
    window.addEventListener("mousemove", onMove, { passive: true });
    return () => window.removeEventListener("mousemove", onMove);
  }, []);

  // Spring-damped, non-overlapping chapter fade & depth curves
  // Stage 1 Rest: 0.00–0.14 | Crossfade 1→2: 0.14–0.22 / 0.22–0.29
  // Stage 2 Rest: 0.29–0.43 | Crossfade 2→3: 0.43–0.50 / 0.50–0.57
  // Stage 3 Rest: 0.57–0.73 | Crossfade 3→4: 0.73–0.80 / 0.80–0.87
  // Stage 4 Rest: 0.87–1.00
  const ch1Opacity = useTransform(smoothProgress, [0, 0.14, 0.22], [1, 1, 0]);
  const ch1Y = useTransform(smoothProgress, [0.14, 0.22], [0, -32]);
  const ch1Scale = useTransform(smoothProgress, [0.14, 0.22], [1, 0.97]);

  const ch2Opacity = useTransform(smoothProgress, [0.22, 0.29, 0.43, 0.5], [0, 1, 1, 0]);
  const ch2Y = useTransform(smoothProgress, [0.22, 0.29, 0.43, 0.5], [32, 0, 0, -32]);
  const ch2Scale = useTransform(smoothProgress, [0.22, 0.29, 0.43, 0.5], [0.97, 1, 1, 0.97]);

  const ch3Opacity = useTransform(smoothProgress, [0.5, 0.57, 0.73, 0.8], [0, 1, 1, 0]);
  const ch3Y = useTransform(smoothProgress, [0.5, 0.57, 0.73, 0.8], [32, 0, 0, -32]);
  const ch3Scale = useTransform(smoothProgress, [0.5, 0.57, 0.73, 0.8], [0.97, 1, 1, 0.97]);

  const ch4Opacity = useTransform(smoothProgress, [0.8, 0.87, 1], [0, 1, 1]);
  const ch4Y = useTransform(smoothProgress, [0.8, 0.87], [32, 0]);
  const ch4Scale = useTransform(smoothProgress, [0.8, 0.87], [0.97, 1]);

  const stageExitOpacity = useTransform(smoothExit, [0, 0.65], [1, 0.12]);
  const stageExitY = useTransform(smoothExit, [0, 1], [0, -40]);

  return (
    <>
      {/* ── DESKTOP: Sticky 400vh 3D Scroll Stage ── */}
      <div ref={stageRef} className="hidden md:block relative h-[400vh] bg-[#070708]">
        {/* Anchor targets aligned to resting plateaus */}
        <div id="extraction" className="absolute top-[36%] h-px w-px" />
        <div id="vault" className="absolute top-[64%] h-px w-px" />

        <div className="sticky top-0 h-screen w-full overflow-hidden">
          <motion.div
            style={{ opacity: stageExitOpacity, y: stageExitY }}
            className="relative h-full w-full will-change-transform"
          >
            {/* Full-screen 3D Canvas */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
              className="absolute inset-0 z-0 pointer-events-none"
            >
              {scene === "desktop" && <TwinScene3D
                scrollProgressRef={scrollProgressRef}
                mouseRef={mouseRef}
              />}
            </motion.div>

            {/* Minimal Chapter Progress Rail (right edge) */}
            <div className="pointer-events-none absolute right-6 top-1/2 -translate-y-1/2 z-20 flex flex-col gap-3">
              {[0, 1, 2, 3].map((idx) => (
                <span
                  key={idx}
                  className={`w-1 rounded-full transition-all duration-500 ease-out ${
                    chapter === idx
                      ? idx === 2
                        ? "h-7 bg-[#10B981]"
                        : "h-7 bg-white"
                      : "h-2 bg-white/20"
                  }`}
                />
              ))}
            </div>

            {/* Stage 1 Overlay — Left-aligned with edge-less dark gradient scrim */}
            <motion.div
              style={{ opacity: ch1Opacity, y: ch1Y, scale: ch1Scale }}
              className={`absolute inset-0 z-10 flex items-center will-change-transform bg-gradient-to-r from-[#070708]/95 via-[#070708]/75 to-transparent ${
                chapter === 0 ? "pointer-events-auto" : "pointer-events-none"
              }`}
            >
              <div className="max-w-6xl w-full mx-auto px-6">
                <div className="max-w-xl space-y-6">
                  <motion.h1
                    initial={{ opacity: 0, y: 18, filter: "blur(5px)" }}
                    animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                    transition={{ duration: 0.7, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
                    className="text-5xl lg:text-[4rem] font-semibold tracking-tight leading-[1.04] text-white"
                  >
                    Your chats are noise.
                    <br />
                    <span className="text-[#8E8E93]">TwinLabs is memory.</span>
                  </motion.h1>
                  <motion.p
                    initial={{ opacity: 0, y: 18, filter: "blur(5px)" }}
                    animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                    transition={{ duration: 0.7, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    className="text-base lg:text-lg text-[#8E8E93] leading-relaxed max-w-md"
                  >
                    Extracts tasks, deadlines, and replies from Telegram &amp;
                    WhatsApp—locally.
                  </motion.p>
                  <motion.div
                    initial={{ opacity: 0, y: 18, filter: "blur(5px)" }}
                    animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                    transition={{ duration: 0.7, delay: 0.28, ease: [0.22, 1, 0.36, 1] }}
                    className="flex flex-wrap items-center gap-4 pt-2"
                  >
                    <Link
                      href="/signup"
                      className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-white text-[#070708] text-sm font-semibold hover:bg-zinc-200 transition-colors"
                    >
                      Get Started
                      <ArrowRight size={15} />
                    </Link>
                    <button
                      type="button"
                      onClick={() => setDemoOpen(true)}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-full border border-white/15 bg-white/[0.04] text-white text-sm font-medium hover:bg-white/[0.09] hover:border-white/30 transition-colors"
                    >
                      <Play size={13} className="fill-current text-emerald-400" />
                      Watch 30s Demo
                    </button>
                    <span className="inline-flex items-center gap-1.5 text-xs font-mono text-[#8E8E93]">
                      Scroll <ArrowDown size={13} />
                    </span>
                  </motion.div>
                </div>
              </div>
            </motion.div>

            {/* Stage 2 Overlay — Right-aligned with reversed dark gradient scrim */}
            <motion.div
              style={{ opacity: ch2Opacity, y: ch2Y, scale: ch2Scale }}
              className="pointer-events-none absolute inset-0 z-10 flex items-center will-change-transform bg-gradient-to-l from-[#070708]/95 via-[#070708]/75 to-transparent"
            >
              <div className="max-w-6xl w-full mx-auto px-6 flex justify-end">
                <div className="max-w-md space-y-4">
                  <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#8E8E93]">
                    01 / EXTRACTION
                  </p>
                  <h2 className="text-4xl lg:text-5xl font-semibold tracking-tight leading-[1.06] text-white">
                    Every commitment, caught.
                  </h2>
                  <p className="text-base text-[#8E8E93] leading-relaxed">
                    Group chats and voice notes transcribed via Groq Whisper funnel into
                    the Neural Core—turning chaotic threads into structured tasks and
                    memories automatically.
                  </p>
                </div>
              </div>
            </motion.div>

            {/* Stage 3 Overlay — Left-aligned with dark gradient scrim */}
            <motion.div
              style={{ opacity: ch3Opacity, y: ch3Y, scale: ch3Scale }}
              className="pointer-events-none absolute inset-0 z-10 flex items-center will-change-transform bg-gradient-to-r from-[#070708]/95 via-[#070708]/75 to-transparent"
            >
              <div className="max-w-6xl w-full mx-auto px-6">
                <div className="max-w-md space-y-5">
                  <p className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.2em] text-[#10B981]">
                    <Lock size={12} /> 02 / LOCAL VAULT
                  </p>
                  <h2 className="text-4xl lg:text-5xl font-semibold tracking-tight leading-[1.06] text-white">
                    Encrypted on your device. Wiped from ours.
                  </h2>
                  <p className="text-sm font-mono tracking-wide text-[#8E8E93] pt-2 border-t border-white/10">
                    RSA-2048 &nbsp;·&nbsp; AES-256-GCM &nbsp;·&nbsp;{" "}
                    <span className="text-[#10B981]">0B Server Storage</span>
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {[
                      { k: "Keypair", v: "Local Browser" },
                      { k: "Sync", v: "E2E Sealed" },
                      { k: "Server Logs", v: "Wiped" },
                    ].map((pill) => (
                      <span
                        key={pill.k}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#11131A]/90 border border-white/10 text-[11px] font-mono text-zinc-300"
                      >
                        <span className="text-[#8E8E93]">{pill.k}:</span>
                        <span className="text-[#10B981] font-semibold">{pill.v}</span>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>

            {/* Stage 4 Overlay — Crown Vault above, zero text overlap, wider max-w-6xl cards */}
            <motion.div
              style={{ opacity: ch4Opacity, y: ch4Y, scale: ch4Scale }}
              className={`absolute inset-0 z-10 flex flex-col justify-center pt-40 lg:pt-48 pb-12 will-change-transform bg-gradient-to-t from-[#070708]/95 via-[#070708]/55 to-transparent ${
                chapter === 3 ? "pointer-events-auto" : "pointer-events-none"
              }`}
            >
              <div className="max-w-6xl w-full mx-auto px-6 text-center">
                <div className="space-y-2.5 mb-10">
                  <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#8E8E93]">
                    03 / READY TO ACT
                  </p>
                  <h2 className="text-3xl lg:text-5xl font-semibold tracking-tight text-white">
                    Three structured outputs. Zero scrolling.
                  </h2>
                </div>
                <InteractiveOutputCards />
              </div>
            </motion.div>
          </motion.div>

          {/* Soft bottom obsidian feather so Stage 4 dissolves smoothly into PostScrollSandbox */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-28 z-20 bg-gradient-to-t from-[#070708] via-[#070708]/70 to-transparent"
          />
        </div>
      </div>

      {/* ── MOBILE: Clean Touch-Friendly Fallback ── */}
      <div className="md:hidden bg-[#070708] pt-24 pb-16 px-6 space-y-16">
        <div className="space-y-5">
          <div className="h-48 w-full">{scene === "mobile" && <MobileOrb />}</div>
          <h1 className="text-4xl font-semibold tracking-tight leading-[1.06] text-white">
            Your chats are noise.
            <br />
            <span className="text-[#8E8E93]">TwinLabs is memory.</span>
          </h1>
          <p className="text-sm text-[#8E8E93] leading-relaxed">
            Extracts tasks, deadlines, and replies from Telegram &amp; WhatsApp—locally.
          </p>
          <Link
            href="/signup"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-white text-[#070708] text-sm font-semibold"
          >
            Get Started <ArrowRight size={14} />
          </Link>
        </div>

        <div id="extraction" className="space-y-3 pt-8 border-t border-white/10">
          <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#8E8E93]">
            01 / EXTRACTION
          </p>
          <h2 className="text-2xl font-semibold tracking-tight text-white">
            Every commitment, caught.
          </h2>
          <p className="text-sm text-[#8E8E93] leading-relaxed">
            Group chats and Groq Whisper voice notes are automatically parsed into
            structured tasks and long-term memories.
          </p>
        </div>

        <div id="vault" className="space-y-3 pt-8 border-t border-white/10">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.2em] text-[#10B981]">
            <Lock size={11} /> 02 / LOCAL VAULT
          </p>
          <h2 className="text-2xl font-semibold tracking-tight text-white">
            Encrypted on your device. Wiped from ours.
          </h2>
          <p className="text-xs font-mono text-[#8E8E93]">
            RSA-2048 · AES-256-GCM · <span className="text-[#10B981]">0B Server Storage</span>
          </p>
        </div>

        <div className="space-y-5 pt-8 border-t border-white/10">
          <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#8E8E93]">
            03 / READY TO ACT
          </p>
          <InteractiveOutputCards />
        </div>
      </div>

      <VideoModal
        open={demoOpen}
        onClose={() => setDemoOpen(false)}
        src="/videos/twinlabs-intro-30s.mp4"
        title="TwinLabs — 30s Product Tour"
        subtitle="Local-first AI Twin for Telegram & WhatsApp · 1080p"
      />
    </>
  );
}
