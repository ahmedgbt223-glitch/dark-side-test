export default function BlockConfirmation({ onConfirm, onClose }: { onConfirm: () => void; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" role="dialog" aria-modal>
      <div className="bg-panel border border-line rounded-2xl p-6 max-w-sm w-full space-y-4">
        <h2 className="text-lg font-bold">Block this person?</h2>
        <p className="text-sm text-zinc-400">You'll leave this chat and won't be matched with them again for 24 hours.</p>
        <div className="flex gap-2"><button onClick={onClose} className="flex-1 border border-line rounded-xl py-2.5">Cancel</button><button onClick={onConfirm} className="flex-1 bg-red-500 text-white font-semibold rounded-xl py-2.5">Block</button></div>
      </div>
    </div>
  );
}
