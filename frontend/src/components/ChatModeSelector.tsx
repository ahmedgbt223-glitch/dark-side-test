export default function ChatModeSelector() {
  return (
    <div className="grid grid-cols-2 gap-2 w-full" role="radiogroup" aria-label="Chat mode">
      <button role="radio" aria-checked className="rounded-xl border border-accent bg-accent/10 px-4 py-3 text-left"><div className="font-semibold">💬 Text</div><div className="text-xs text-zinc-400">Chat now</div></button>
      <button role="radio" aria-checked={false} disabled className="rounded-xl border border-line px-4 py-3 text-left opacity-50 cursor-not-allowed"><div className="font-semibold">🎥 Video</div><div className="text-xs text-zinc-400">Coming soon</div></button>
    </div>
  );
}
