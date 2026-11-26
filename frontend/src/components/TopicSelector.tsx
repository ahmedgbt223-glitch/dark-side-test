import { useState } from "react";
const SUGGEST = ["music", "movies", "gaming", "tech", "books", "sports"];
export default function TopicSelector({ topics, onChange }: { topics: string[]; onChange: (t: string[]) => void }) {
  const [v, setV] = useState("");
  const toggle = (t: string) => onChange(topics.includes(t) ? topics.filter((x) => x !== t) : topics.length < 5 ? [...topics, t] : topics);
  const add = () => { const t = v.trim().toLowerCase().slice(0, 24); if (t && !topics.includes(t) && topics.length < 5) onChange([...topics, t]); setV(""); };
  return (
    <div className="w-full">
      <div className="text-xs text-zinc-400 mb-2">Interests (optional) · we'll try to match you with someone who shares them</div>
      <div className="flex flex-wrap gap-2">
        {[...new Set([...topics, ...SUGGEST])].map((t) => (
          <button key={t} onClick={() => toggle(t)} className={`px-3 py-1 rounded-full text-sm border ${topics.includes(t) ? "bg-accent text-black border-accent" : "border-line text-zinc-300 hover:border-zinc-500"}`}>{t}</button>
        ))}
        <input value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} onBlur={add} maxLength={24} placeholder="+ add your own" className="px-3 py-1 rounded-full text-sm bg-transparent border border-line outline-none focus:border-accent w-32" />
      </div>
    </div>
  );
}
