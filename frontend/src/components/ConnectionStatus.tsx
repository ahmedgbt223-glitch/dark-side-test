import type { Conn } from "../useChat";
export default function ConnectionStatus({ conn }: { conn: Conn }) {
  if (conn === "online") return null;
  return <div className="bg-amber-500/20 text-amber-200 text-xs text-center py-1.5" role="status">{conn === "connecting" ? "Connecting..." : "Connection lost. Reconnecting..."}</div>;
}
