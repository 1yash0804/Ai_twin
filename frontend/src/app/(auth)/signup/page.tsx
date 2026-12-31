"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { motion } from "framer-motion";
import { FadeUp } from "@/components/animation/MotionWrappers";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  createUser,
  login,
  requestSignupOtp,
  verifySignupOtp,
} from "@/lib/api";
import { saveToken } from "@/lib/auth";
import { MailCheck, Zap } from "lucide-react";

const AuthVaultBackdrop3D = dynamic(
  () => import("@/components/three/AuthVaultBackdrop3D"),
  { ssr: false }
);

export default function SignupPage() {
  const router = useRouter();

  const [mode, setMode] = useState<"otp" | "instant">("otp");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");

  const [step, setStep] = useState<1 | 2>(1);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const prefill = new URLSearchParams(window.location.search).get("email");
    if (prefill) {
      setEmail(prefill);
    }
  }, []);

  const handlePrimarySubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === "instant") {
        await createUser({ username, email, password });
        const session = await login(username, password);
        saveToken(session.access_token);
        localStorage.setItem("username", username);
        router.push("/dashboard");
      } else {
        await requestSignupOtp({ username, email, password });
        setStep(2);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create account");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await verifySignupOtp(email, otp);
      const session = await login(username, password);
      saveToken(session.access_token);
      localStorage.setItem("username", username);
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setLoading(false);
    }
  };

  const inputCls =
    "w-full bg-[#06070A] border border-white/10 rounded-xl px-4 py-3.5 outline-none focus:border-indigo-400/60 transition-colors text-white placeholder-slate-500 text-sm font-medium";

  return (
    <div className="relative min-h-screen aurora-bg text-white flex items-center justify-center p-6 overflow-hidden">
      <AuthVaultBackdrop3D />

      <FadeUp>
        <div className="relative z-10 w-full max-w-md overflow-hidden aurora-panel rounded-2xl p-8 sm:p-10 shadow-2xl">
          <div className="pointer-events-none absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-emerald-400/50 to-transparent" />

          {/* Header */}
          <div className="text-center mb-6 space-y-2">
            <Link
              href="/"
              className="inline-block text-xs font-mono uppercase tracking-[0.22em] text-emerald-400 hover:opacity-80 transition-opacity"
            >
              TwinLabs
            </Link>
            <h1 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">
              {step === 1 ? "Create your account" : "Verify your email"}
            </h1>
            <p className="text-sm text-slate-400">
              {step === 1
                ? "Connect Telegram & WhatsApp to your encrypted AI Twin."
                : `Enter the 6-digit code sent to ${email}.`}
            </p>
          </div>

          {step === 1 && (
            <div className="grid grid-cols-2 p-1 mb-6 rounded-xl bg-[#06070A] border border-white/10">
              <button
                type="button"
                onClick={() => {
                  setMode("otp");
                  setError(null);
                }}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  mode === "otp"
                    ? "bg-white text-[#06070A]"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <MailCheck size={13} /> Email OTP
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("instant");
                  setError(null);
                }}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  mode === "instant"
                    ? "bg-white text-[#06070A]"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <Zap size={13} /> Instant Setup
              </button>
            </div>
          )}

          {mode === "otp" && (
            <div className="flex items-center gap-2.5 mb-6">
              {[1, 2].map((s) => (
                <div
                  key={s}
                  className={`flex-1 h-1 rounded-full transition-all duration-300 ${
                    s <= step ? "bg-emerald-400" : "bg-white/10"
                  }`}
                />
              ))}
            </div>
          )}

          {step === 1 && (
            <form className="space-y-4" onSubmit={handlePrimarySubmit}>
              <div className="space-y-1.5">
                <label className="text-[11px] font-mono text-slate-400 uppercase tracking-widest">
                  Username
                </label>
                <input
                  type="text"
                  placeholder="yash"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  className={inputCls}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[11px] font-mono text-slate-400 uppercase tracking-widest">
                  Email
                </label>
                <input
                  type="email"
                  placeholder="yash@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className={inputCls}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[11px] font-mono text-slate-400 uppercase tracking-widest">
                  Password
                </label>
                <input
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className={inputCls}
                />
              </div>

              {error && (
                <p className="text-xs font-medium text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-lg px-3 py-2">
                  {error}
                </p>
              )}

              <motion.button
                type="submit"
                disabled={loading}
                whileTap={{ scale: 0.98 }}
                className="w-full bg-white text-[#06070A] font-semibold text-sm py-3.5 rounded-xl hover:bg-slate-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed mt-1"
              >
                {loading
                  ? mode === "instant"
                    ? "Creating workspace..."
                    : "Sending code..."
                  : mode === "instant"
                  ? "Create Account Instantly"
                  : "Continue with OTP"}
              </motion.button>
            </form>
          )}

          {step === 2 && (
            <form className="space-y-5" onSubmit={handleVerifyOtp}>
              <div className="space-y-1.5">
                <label className="text-[11px] font-mono text-slate-400 uppercase tracking-widest">
                  Verification Code
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="000000"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                  required
                  className="w-full bg-[#06070A] border border-white/10 rounded-xl px-5 py-4 outline-none focus:border-emerald-400/60 transition-colors text-white font-mono font-bold text-2xl tracking-[0.5em] text-center"
                />
              </div>

              {error && (
                <p className="text-xs font-medium text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-lg px-3 py-2">
                  {error}
                </p>
              )}

              <motion.button
                type="submit"
                disabled={loading || otp.length !== 6}
                whileTap={{ scale: 0.98 }}
                className="w-full bg-white text-[#06070A] font-semibold text-sm py-3.5 rounded-xl hover:bg-slate-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? "Verifying..." : "Create Account"}
              </motion.button>

              <button
                type="button"
                onClick={() => {
                  setStep(1);
                  setError(null);
                  setOtp("");
                }}
                className="w-full text-xs font-mono text-slate-400 hover:text-white transition-colors"
              >
                ← Back and resend
              </button>
            </form>
          )}

          <p className="text-center mt-7 text-xs text-slate-400">
            Already have an account?{" "}
            <Link
              href="/login"
              className="text-white font-semibold hover:underline"
            >
              Sign in
            </Link>
          </p>
        </div>
      </FadeUp>
    </div>
  );
}
