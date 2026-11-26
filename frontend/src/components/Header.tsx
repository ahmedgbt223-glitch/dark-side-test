import Logo from "./Logo";
export default function Header({ online }: { online: number }) {
  return (
    <header className="flex items-center justify-between px-4 py-3 border-b border-line">
      <a href="/" aria-label="Dark side home"><Logo /></a>
      {online > 0 && <span className="text-xs text-zinc-400 flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-emerald-400" />{online} online</span>}
    </header>
  );
}
