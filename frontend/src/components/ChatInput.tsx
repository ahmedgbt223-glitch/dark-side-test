import { useRef, useState } from "react";
export default function ChatInput({ onSend, onTyping, disabled }: { onSend: (t: string) => void; onTyping: (on: boolean) => void; disabled?: boolean }) {
  const [v, setV] = useState("");
  const timer = useRef<number>();
  const typing = useRef(false);
  const stop = () => { if (typing.current) { typing.current = false; onTyping(false); } };
  const submit = () => { const t = v.trim(); if (!t || disabled) return; onSend(t); setV(""); stop(); };
  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="flex gap-2 p-3 border-t border-line" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
      <input autoFocus value={v} disabled={disabled} maxLength={1000} aria-label="Message"
        onChange={(e) => { setV(e.target.value); if (!typing.current) { typing.current = true; onTyping(true); } clearTimeout(timer.current); timer.current = window.setTimeout(stop, 1500); }}
        placeholder="Type a message..." className="flex-1 bg-panel border border-line rounded-xl px-4 py-3 outline-none focus:border-accent text-base" />
      <button type="submit" disabled={disabled || !v.trim()} className="bg-accent text-black font-semibold rounded-xl px-5 disabled:opacity-40">Send</button>
    </form>
  );
}
