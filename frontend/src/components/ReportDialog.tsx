import { useState } from "react";
const CATS: [string, string][] = [["harassment", "Harassment"], ["offensive", "Offensive behavior"], ["spam", "Spam"], ["sexual", "Sexual misconduct"], ["threats", "Threats"], ["other", "Other"]];
export default function ReportDialog({ onSubmit, onClose }: { onSubmit: (c: string, note: string) => void; onClose: () => void }) {
  const [c, setC] = useState("harassment");
  const [note, setNote] = useState("");
  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" role="dialog" aria-modal>
      <div className="bg-panel border border-line rounded-2xl p-6 max-w-sm w-full space-y-3">
        <h2 className="text-lg font-bold">Report this person</h2>
        <div className="grid grid-cols-2 gap-2">{CATS.map(([k, l]) => <button key={k} onClick={() => setC(k)} className={`rounded-lg border px-3 py-2 text-sm text-left ${c === k ? "border-accent bg-accent/10" : "border-line"}`}>{l}</button>)}</div>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="Details (optional)" className="w-full bg-ink border border-line rounded-lg p-2 text-sm outline-none focus:border-accent" rows={2} />
        <p className="text-xs text-zinc-500">You'll leave this chat right away. The conversation itself is not saved or sent.</p>
        <div className="flex gap-2"><button onClick={onClose} className="flex-1 border border-line rounded-xl py-2.5">Cancel</button><button onClick={() => onSubmit(c, note)} className="flex-1 bg-red-500 text-white font-semibold rounded-xl py-2.5">Report &amp; leave</button></div>
      </div>
    </div>
  );
}
