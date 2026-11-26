import { useState } from "react";
import Logo from "./Logo";
export default function GateScreen({ onSubmit, error }: { onSubmit: (c: string) => void; error: string }) {
  const [v, setV] = useState("");
  return (
    <main className="flex-1 flex flex-col items-center justify-center gap-5 p-6 text-center">
      <Logo size={48} />
      <h1 className="text-xl font-bold">Private test</h1>
      <p className="text-sm text-zinc-400 max-w-xs">This copy of Dark side is invite-only. Enter the access code you were given.</p>
      <form onSubmit={(e) => { e.preventDefault(); if (v.trim()) onSubmit(v.trim()); }} className="w-full max-w-xs space-y-3">
        <input autoFocus value={v} onChange={(e) => setV(e.target.value)} placeholder="Access code" aria-label="Access code" className="w-full bg-panel border border-line rounded-xl px-4 py-3 outline-none focus:border-accent text-center" />
        {error && <div role="alert" className="text-sm text-red-300">{error}</div>}
        <button className="w-full bg-accent text-black font-semibold rounded-xl py-3">Enter</button>
      </form>
    </main>
  );
}
