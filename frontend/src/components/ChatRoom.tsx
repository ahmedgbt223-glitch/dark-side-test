import { useEffect, useRef, useState } from "react";
import type { Msg, Partner } from "../useChat";
import AdSlot from "./AdSlot";
import PartnerCard from "./PartnerCard";
import ChatMessage from "./ChatMessage";
import ChatInput from "./ChatInput";
import TypingIndicator from "./TypingIndicator";
import SkipButton from "./SkipButton";
import StopButton from "./StopButton";
import ReportDialog from "./ReportDialog";
import BlockConfirmation from "./BlockConfirmation";

type P = { msgs: Msg[]; typing: boolean; shared: string[]; partner: Partner | null; onSend: (t: string) => void; onTyping: (b: boolean) => void; onSkip: () => void; onStop: () => void; onReport: (c: string, n: string) => void; onBlock: () => void };
export default function ChatRoom(p: P) {
  const end = useRef<HTMLDivElement>(null);
  const [rep, setRep] = useState(false);
  const [blk, setBlk] = useState(false);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [p.msgs, p.typing]);
  return (
    <main className="flex-1 min-h-0 flex flex-col w-full max-w-2xl mx-auto sm:border-x border-line">
      <AdSlot slot="chat" />
      {p.partner && <PartnerCard p={p.partner} />}
      {p.shared.length > 0 && <div className="text-xs text-accent text-center py-1">You both like: {p.shared.join(", ")}</div>}
      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2" aria-live="polite">
        {p.msgs.map((m) => <ChatMessage key={m.id} m={m} />)}
        <div ref={end} />
      </div>
      <TypingIndicator show={p.typing} />
      <div className="border-t border-line bg-ink" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <div className="grid grid-cols-4 gap-2 px-3 pt-2" data-testid="controls">
          <SkipButton onClick={p.onSkip} /><StopButton onClick={p.onStop} />
          <button onClick={() => setRep(true)} className="rounded-xl border border-line py-3 text-sm text-zinc-300 hover:border-red-400 active:scale-95">Report</button>
          <button onClick={() => setBlk(true)} className="rounded-xl border border-line py-3 text-sm text-zinc-300 hover:border-zinc-500 active:scale-95">Block</button>
        </div>
        <ChatInput onSend={p.onSend} onTyping={p.onTyping} />
      </div>
      {rep && <ReportDialog onClose={() => setRep(false)} onSubmit={(c, n) => { setRep(false); p.onReport(c, n); }} />}
      {blk && <BlockConfirmation onClose={() => setBlk(false)} onConfirm={() => { setBlk(false); p.onBlock(); }} />}
    </main>
  );
}
