import AdSlot from "./AdSlot";
export default function MatchmakingScreen({ onCancel, notice }: { onCancel: () => void; notice: string }) {
  return (
    <main className="flex-1 flex flex-col items-center justify-center gap-6 p-6 text-center">
      <div className="relative w-24 h-24 flex items-center justify-center">
        <span className="absolute inset-0 rounded-full bg-accent/40 pulse-ring" />
        <span className="absolute inset-0 rounded-full bg-accent/30 pulse-ring" style={{ animationDelay: ".9s" }} />
        <span className="relative w-10 h-10 rounded-full bg-accent" />
      </div>
      {notice && <div className="text-amber-300 text-sm">{notice}</div>}
      <div className="text-lg" role="status">Looking for someone to chat with...</div>
      <button onClick={onCancel} className="px-8 py-3 rounded-xl border border-line text-zinc-300 hover:border-zinc-500">Cancel</button>
      <AdSlot slot="searching" />
    </main>
  );
}
