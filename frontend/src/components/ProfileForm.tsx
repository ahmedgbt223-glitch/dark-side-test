import type { Profile } from "../useChat";
const GENDERS: [string, string][] = [["male", "Male"], ["female", "Female"], ["nonbinary", "Non-binary"], ["prefer_not", "Prefer not to say"]];
const PURPOSES = ["Make friends", "Casual chat", "Practice a language", "Share interests", "Just curious"];
export function profileError(p: Profile): string {
  if (!p.name.trim()) return "Enter a nickname.";
  if (p.age === "" || !Number.isFinite(Number(p.age))) return "Enter your age.";
  if (Number(p.age) < 18) return "You must be 18 or older to use Dark side.";
  if (Number(p.age) > 99) return "Enter a valid age.";
  if (!p.gender) return "Choose a gender.";
  if (!p.purpose.trim()) return "Tell us why you're here.";
  return "";
}
export default function ProfileForm({ value, onChange, error }: { value: Profile; onChange: (p: Profile) => void; error: string }) {
  const set = (k: keyof Profile, v: string | number) => onChange({ ...value, [k]: v } as Profile);
  const input = "w-full bg-panel border border-line rounded-xl px-3 py-2.5 outline-none focus:border-accent text-base";
  return (
    <div className="w-full text-left space-y-3" role="group" aria-label="Your details">
      <p className="text-xs text-zinc-400">Your partner will see these details. They are self-reported and not verified.</p>
      <div className="grid grid-cols-3 gap-2">
        <label className="col-span-2 text-xs text-zinc-400">Nickname<input className={input + " mt-1"} maxLength={24} value={value.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Sam" autoComplete="off" /></label>
        <label className="text-xs text-zinc-400">Age<input className={input + " mt-1"} inputMode="numeric" type="number" min={18} max={99} value={value.age} onChange={(e) => set("age", e.target.value === "" ? "" : Number(e.target.value))} placeholder="18+" /></label>
      </div>
      <div>
        <div className="text-xs text-zinc-400 mb-1">Gender</div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">{GENDERS.map(([k, l]) => <button type="button" key={k} onClick={() => set("gender", k)} aria-pressed={value.gender === k} className={`rounded-xl border px-2 py-2 text-sm ${value.gender === k ? "border-accent bg-accent/10" : "border-line"}`}>{l}</button>)}</div>
      </div>
      <label className="block text-xs text-zinc-400">Why are you here?
        <input className={input + " mt-1"} maxLength={80} value={value.purpose} onChange={(e) => set("purpose", e.target.value)} placeholder="e.g. Make friends" />
      </label>
      <div className="flex flex-wrap gap-1.5">{PURPOSES.map((x) => <button type="button" key={x} onClick={() => set("purpose", x)} className="px-2.5 py-1 rounded-full text-xs border border-line text-zinc-300">{x}</button>)}</div>
      {error && <div role="alert" className="text-sm text-red-300 bg-red-500/10 rounded-lg px-3 py-2">{error}</div>}
    </div>
  );
}
