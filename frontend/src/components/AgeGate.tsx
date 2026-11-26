export default function AgeGate({ onAccept, onCancel }: { onAccept: () => void; onCancel: () => void }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" role="dialog" aria-modal>
      <div className="bg-panel border border-line rounded-2xl p-6 max-w-sm w-full space-y-4">
        <h2 className="text-xl font-bold">Before you start</h2>
        <ul className="text-sm text-zinc-300 space-y-2 list-disc pl-5">
          <li>You are <b>18 or older</b>.</li>
          <li>Be kind. No harassment, threats, spam or sexual content involving minors. Ever.</li>
          <li>Your nickname, age, gender and purpose are shown to your partner (self-reported, unverified). Chats are not saved. Never share personal details.</li>
          <li>You agree to the Terms and Privacy Policy.</li>
        </ul>
        <button onClick={onAccept} className="w-full bg-accent text-black font-semibold rounded-xl py-3">I'm 18+ and I agree</button>
        <button onClick={onCancel} className="w-full text-sm text-zinc-400">I'm under 18 / leave</button>
      </div>
    </div>
  );
}
