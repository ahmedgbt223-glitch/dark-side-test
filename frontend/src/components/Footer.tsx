export default function Footer({ onLegal }: { onLegal: (k: "terms" | "privacy" | "safety") => void }) {
  return (
    <footer className="px-4 py-4 text-xs text-zinc-500 flex flex-wrap gap-4 justify-center border-t border-line">
      <span>© Dark side · 18+ only</span>
      <button className="hover:text-zinc-300" onClick={() => onLegal("terms")}>Terms</button>
      <button className="hover:text-zinc-300" onClick={() => onLegal("privacy")}>Privacy</button>
      <button className="hover:text-zinc-300" onClick={() => onLegal("safety")}>Safety tips</button>
    </footer>
  );
}
