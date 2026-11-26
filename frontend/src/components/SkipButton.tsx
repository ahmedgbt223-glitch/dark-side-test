export default function SkipButton({ onClick }: { onClick: () => void }) {
  return <button onClick={onClick} className="bg-accent text-black font-semibold rounded-xl py-3 active:scale-95">Skip ⏭</button>;
}
