import type { Msg } from "../useChat";
export default function ChatMessage({ m }: { m: Msg }) {
  if (m.from === "system") return <div className="text-center text-xs text-zinc-500 py-1">{m.text}</div>;
  const me = m.from === "me";
  return (
    <div className={`flex ${me ? "justify-end" : "justify-start"}`}>
      <div className={`max-w-[80%] px-3.5 py-2 rounded-2xl text-[15px] break-words whitespace-pre-wrap ${me ? "bg-accent text-black rounded-br-sm" : "bg-panel border border-line rounded-bl-sm"}`}>
        <span className="sr-only">{me ? "You: " : "Stranger: "}</span>{m.text}
      </div>
    </div>
  );
}
