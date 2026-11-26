import { useCallback, useEffect, useRef, useState } from "react";

export type Phase = "idle" | "searching" | "chatting";
export type Msg = { id: number; from: "me" | "them" | "system"; text: string };
export type Profile = { name: string; age: number | ""; gender: string; purpose: string };
export type Partner = { name: string; age: number; gender: string; purpose: string };
export type Conn = "connecting" | "online" | "offline" | "denied";
export type Transport = "websocket" | "backup";

// Backup transport for networks/PCs that block WebSockets: Server-Sent Events down, HTTP POST up.
// Exposes the small part of the WebSocket API that useChat uses.
class SseSocket {
  readyState = 0;
  onopen: (() => void) | null = null;
  onclose: ((ev: { code: number }) => void) | null = null;
  onmessage: ((ev: { data: string }) => void) | null = null;
  private es: EventSource;
  constructor(private query: string) {
    this.es = new EventSource(`/api/stream?${query}`);
    this.es.onopen = () => { if (this.readyState === 0) { this.readyState = 1; this.onopen?.(); } };
    this.es.onmessage = (e) => this.onmessage?.({ data: e.data });
    this.es.onerror = () => { if (this.readyState !== 3) { this.readyState = 3; this.es.close(); this.onclose?.({ code: 1006 }); } };
  }
  send(data: string) {
    fetch(`/api/send?${this.query}`, { method: "POST", body: data, headers: { "Content-Type": "text/plain" } }).catch(() => {});
  }
  close() { this.readyState = 3; this.es.close(); }
}

function token(): string {
  let t = localStorage.getItem("ds_token");
  if (!t || t.length < 16) {
    t = Array.from(crypto.getRandomValues(new Uint8Array(24))).map((b) => b.toString(16).padStart(2, "0")).join("");
    localStorage.setItem("ds_token", t);
  }
  return t;
}
const query = (code: string) => `token=${token()}${code ? `&code=${encodeURIComponent(code)}` : ""}`;
const wsUrl = (code: string) => {
  const base = (import.meta as any).env.VITE_WS_URL || `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`;
  return `${base}?token=${token()}${code ? `&code=${encodeURIComponent(code)}` : ""}`;
};

export function useChat(code: string | null) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [conn, setConn] = useState<Conn>("connecting");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [online, setOnline] = useState(0);
  const [notice, setNotice] = useState("");
  const [shared, setShared] = useState<string[]>([]);
  const [partner, setPartner] = useState<Partner | null>(null);
  const [formError, setFormError] = useState("");
  const [transport, setTransport] = useState<Transport>("websocket");
  const ws = useRef<WebSocket | SseSocket | null>(null);
  const wsFails = useRef(0); // consecutive WebSocket attempts that never opened
  const useBackup = useRef(false);
  const id = useRef(0);
  const retry = useRef(0);
  const closed = useRef(false);
  const lastStart = useRef<unknown>(null);
  const phaseRef = useRef<Phase>("idle");
  phaseRef.current = phase;

  const add = (from: Msg["from"], text: string) => setMsgs((m) => [...m, { id: ++id.current, from, text }]);

  const connect = useCallback(() => {
    if (closed.current || code === null) return;
    setConn("connecting");
    const w: any = useBackup.current ? new SseSocket(query(code)) : new WebSocket(wsUrl(code));
    ws.current = w;
    let opened = false;
    let giveUp: ReturnType<typeof setTimeout> | undefined;
    if (!useBackup.current) {
      // a WebSocket that is blocked often hangs instead of failing: give it 4 seconds
      giveUp = setTimeout(() => { if (!opened && ws.current === w) w.close(); }, 4000);
    }
    w.onopen = () => { opened = true; clearTimeout(giveUp); retry.current = 0; wsFails.current = 0; setTransport(useBackup.current ? "backup" : "websocket"); setConn("online"); };
    w.onclose = (ev: { code: number }) => {
      clearTimeout(giveUp);
      if (ws.current !== w) return; // stale socket from a previous effect run
      if (!opened && !useBackup.current && ev.code !== 4401 && ++wsFails.current >= 1) {
        useBackup.current = true; setTransport("backup"); retry.current = 0; // switch to the backup connection
        setTimeout(connect, 0); return;
      }
      if (ev.code === 4401) { closed.current = true; setConn("denied"); return; }
      setConn("offline");
      if (closed.current) return;
      const d = Math.min(8000, 500 * 2 ** retry.current++);
      setTimeout(connect, d);
    };
    w.onmessage = (e: { data: string }) => {
      const m = JSON.parse(e.data);
      switch (m.type) {
        case "online": setOnline(m.count); break;
        case "ready":
          // server has no active state for us (e.g. restart): reset the UI if we thought we were in something
          if (phaseRef.current !== "idle") { setPhase("idle"); setNotice("Connection was reset."); }
          break;
        case "searching": setPhase("searching"); setPartner(null); setPartnerTyping(false); break;
        case "matched":
          setPhase("chatting"); setShared(m.shared_topics || []); setPartner(m.partner || null);
          if (!m.resumed) { setMsgs([]); setNotice(""); add("system", "You're connected. Say hi!"); }
          break;
        case "message": add("them", m.text); setPartnerTyping(false); break;
        case "sent": add("me", m.text); break;
        case "typing": setPartnerTyping(!!m.on); break;
        case "partner_left":
          setPartnerTyping(false);
          setNotice(m.reason === "disconnected" ? "Your partner disconnected. Finding someone new..." : m.reason === "stopped" ? "Your partner left. Finding someone new..." : "Your partner skipped the conversation. Finding someone new...");
          break;
        case "stopped": setPhase("idle"); setPartner(null); setPartnerTyping(false); break;
        case "blocked": setNotice("User blocked. Finding someone new..."); break;
        case "reported": setNotice("Thanks, report sent. Finding someone new..."); break;
        case "error":
          if (m.code === "under_age" || m.code === "profile_required") { setFormError(m.message); setPhase("idle"); }
          else if (m.code !== "not_in_chat") setNotice(m.message);
          else if (phaseRef.current === "chatting") { /* stale */ }
          if (m.code === "restricted" || m.code === "age_gate") setPhase("idle");
          break;
      }
    };
  }, [code]);

  useEffect(() => {
    closed.current = false;
    connect();
    const ping = setInterval(() => ws.current?.readyState === 1 && ws.current.send('{"type":"ping"}'), 25000);
    return () => { closed.current = true; clearInterval(ping); ws.current?.close(); };
  }, [connect]);

  const send = (o: object) => ws.current?.readyState === 1 && ws.current.send(JSON.stringify(o));
  return {
    phase, conn, transport, msgs, partnerTyping, online, notice, shared, partner, formError,
    start: (profile: Profile, topics: string[], lang = "") => { setFormError(""); setMsgs([]); setNotice(""); send({ type: "start", accepted: true, profile, topics, lang }); },
    cancel: () => send({ type: "cancel" }),
    stop: () => { send({ type: "stop" }); setNotice(""); },
    skip: () => { setMsgs([]); setNotice(""); send({ type: "skip" }); },
    sendMessage: (text: string) => send({ type: "message", text }),
    typing: (on: boolean) => send({ type: "typing", on }),
    block: () => send({ type: "block" }),
    report: (category: string, note: string) => send({ type: "report", category, note }),
    clearNotice: () => setNotice(""),
  };
}
