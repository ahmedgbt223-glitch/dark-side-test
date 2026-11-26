import type { Partner } from "../useChat";
const G: Record<string, string> = { male: "Male", female: "Female", nonbinary: "Non-binary", prefer_not: "Gender not shared" };
export default function PartnerCard({ p }: { p: Partner }) {
  return (
    <div className="px-3 py-2 border-b border-line bg-panel/60" data-testid="partner-card">
      <div className="flex items-center justify-between gap-2">
        <div className="font-semibold truncate">{p.name} <span className="text-zinc-400 font-normal">· {p.age} · {G[p.gender] || p.gender}</span></div>
        <span className="text-xs text-emerald-400 flex items-center gap-1 shrink-0"><span className="w-2 h-2 rounded-full bg-emerald-400" />Available to chat</span>
      </div>
      <div className="text-sm text-zinc-300 truncate">Here for: {p.purpose}</div>
      <div className="text-[11px] text-zinc-500">Self-reported, not verified</div>
    </div>
  );
}
