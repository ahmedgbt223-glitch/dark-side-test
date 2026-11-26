import { useEffect, useState } from "react";
import { useChat } from "./useChat";
import Header from "./components/Header";
import Footer from "./components/Footer";
import LandingPage from "./components/LandingPage";
import MatchmakingScreen from "./components/MatchmakingScreen";
import ChatRoom from "./components/ChatRoom";
import ConnectionStatus from "./components/ConnectionStatus";
import AgeGate from "./components/AgeGate";
import type { Profile } from "./useChat";
import GateScreen from "./components/GateScreen";
import SafetyModal from "./components/SafetyModal";

export default function App() {
  const [gateReq, setGateReq] = useState<boolean | null>(null);
  const [code, setCode] = useState(() => sessionStorage.getItem("ds_code") || "");
  useEffect(() => { fetch("/api/gate").then((r) => r.json()).then((j) => setGateReq(!!j.required)).catch(() => setGateReq(false)); }, []);
  const c = useChat(gateReq === null ? null : code);
  const [gate, setGate] = useState<{ p: Profile; t: string[] } | null>(null);
  const [legal, setLegal] = useState<"terms" | "privacy" | "safety" | null>(null);
  const accepted = () => localStorage.getItem("ds_18") === "1";
  const begin = (p: Profile, t: string[]) => (accepted() ? c.start(p, t) : setGate({ p, t }));
  if (gateReq === null) return <div className="h-full" />;
  if (gateReq && (!code || c.conn === "denied"))
    return <div className="h-full flex flex-col" style={{ height: "100dvh" }}><Header online={0} /><GateScreen error={c.conn === "denied" && code ? "That code didn't work." : ""} onSubmit={(v) => { sessionStorage.setItem("ds_code", v); setCode(v); }} /></div>;
  return (
    <div className="h-full flex flex-col" style={{ height: "100dvh" }}>
      <Header online={c.online} />
      <ConnectionStatus conn={c.conn} transport={c.transport} />
      {c.phase === "idle" && <LandingPage onStart={begin} disabled={c.conn !== "online"} notice={c.notice} formError={c.formError} />}
      {c.phase === "searching" && <MatchmakingScreen onCancel={c.cancel} notice={c.notice} />}
      {c.phase === "chatting" && (
        <ChatRoom msgs={c.msgs} typing={c.partnerTyping} shared={c.shared} partner={c.partner} onSend={c.sendMessage} onTyping={c.typing} onSkip={c.skip} onStop={c.stop} onReport={c.report} onBlock={c.block} />
      )}
      {c.phase === "idle" && <Footer onLegal={setLegal} />}
      {gate && <AgeGate onCancel={() => setGate(null)} onAccept={() => { localStorage.setItem("ds_18", "1"); const g = gate; setGate(null); c.start(g.p, g.t); }} />}
      {legal && <SafetyModal kind={legal} onClose={() => setLegal(null)} />}
    </div>
  );
}
