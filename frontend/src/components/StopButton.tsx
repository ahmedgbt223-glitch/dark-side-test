export default function StopButton({ onClick }: { onClick: () => void }) {
  return <button onClick={onClick} className="border border-line rounded-xl py-3 text-zinc-200 hover:border-zinc-500 active:scale-95">Stop</button>;
}
