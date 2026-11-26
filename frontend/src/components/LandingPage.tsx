import { useState } from "react";
import Logo from "./Logo";
import ChatModeSelector from "./ChatModeSelector";
import TopicSelector from "./TopicSelector";
import AdSlot from "./AdSlot";
import ProfileForm, { profileError } from "./ProfileForm";
import type { Profile } from "../useChat";
import FAQSection from "./FAQSection";

export default function LandingPage({ onStart, disabled, notice, formError }: { onStart: (p: Profile, topics: string[]) => void; disabled: boolean; notice: string; formError: string }) {
  const [topics, setTopics] = useState<string[]>([]);
  const [profile, setProfile] = useState<Profile>(() => { try { return JSON.parse(localStorage.getItem("ds_profile") || "") as Profile; } catch { return { name: "", age: "", gender: "", purpose: "" }; } });
  const [err, setErr] = useState("");
  const go = () => { const e = profileError(profile); setErr(e); if (e) return; localStorage.setItem("ds_profile", JSON.stringify(profile)); onStart(profile, topics); };
  return (
    <main className="flex-1 overflow-auto">
      <div className="max-w-xl mx-auto px-4 pt-10 flex flex-col items-center text-center gap-6">
        <Logo size={56} />
        <h1 className="text-3xl sm:text-4xl font-extrabold">Talk to a random stranger.</h1>
        <p className="text-zinc-400">No sign up. Tell us who you are in 10 seconds and start talking.</p>
        {notice && <div className="text-amber-300 text-sm bg-amber-300/10 rounded-lg px-3 py-2">{notice}</div>}
        <ProfileForm value={profile} onChange={(p) => { setProfile(p); setErr(""); }} error={err || formError} />
        <button disabled={disabled} onClick={go} className="w-full sm:w-72 bg-accent text-black font-bold text-lg rounded-2xl py-4 shadow-lg shadow-accent/20 hover:brightness-110 disabled:opacity-50 active:scale-[.98] transition">
          {disabled ? "Connecting..." : "Start chatting"}
        </button>
        <details className="w-full text-left bg-panel/60 border border-line rounded-xl px-4 py-3">
          <summary className="cursor-pointer text-sm text-zinc-300">Options (mode and interests)</summary>
          <div className="mt-3 space-y-4"><ChatModeSelector /><TopicSelector topics={topics} onChange={setTopics} /></div>
        </details>
        <AdSlot slot="landing" />
        <p className="text-xs text-zinc-500">18+ only. Your nickname, age, gender and purpose are shown to your chat partner (self-reported, unverified). Chats are never saved.</p>
      </div>
      <FAQSection />
    </main>
  );
}
