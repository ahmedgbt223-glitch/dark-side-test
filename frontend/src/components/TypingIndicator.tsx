export default function TypingIndicator({ show }: { show: boolean }) {
  return <div className="h-5 px-4 text-xs text-zinc-400 flex items-center gap-2">{show && <><span className="dots"><span /><span /><span /></span>Stranger is typing</>}</div>;
}
