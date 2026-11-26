import type { Conn, Transport } from "../useChat";
export default function ConnectionStatus({ conn, transport = "websocket" }: { conn: Conn; transport?: Transport }) {
  if (conn === "online") {
    return transport === "backup" ? <div className="bg-sky-500/10 text-sky-200 text-[11px] text-center py-1" role="status">Backup connection in use (your network blocks live sockets). Chat works the same.</div> : null;
  }
  const text = conn === "connecting"
    ? (transport === "backup" ? "Connecting with backup connection..." : "Connecting... if this takes more than a few seconds a backup connection starts automatically.")
    : "Connection lost. Reconnecting...";
  return <div className="bg-amber-500/20 text-amber-200 text-xs text-center py-1.5" role="status">{text}</div>;
}
