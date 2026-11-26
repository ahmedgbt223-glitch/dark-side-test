const TEXT = {
  terms: ["Terms of Service", ["You must be 18 or older to use Dark side. Entering an age under 18 is rejected.", "The nickname, age, gender and purpose you enter are shown to your partner, must be truthful and must not impersonate anyone. You are responsible for what you send. Harassment, hate, threats, spam, illegal content and any sexual content involving minors are forbidden and will be reported to authorities where required.", "We may restrict access to protect users. The service is provided as is, without warranty.", "This is a template; have it reviewed by a lawyer for your jurisdiction before public launch."]],
  privacy: ["Privacy Policy", ["No account, email or password. You enter a nickname, age, gender and purpose; these are shown to the person you are matched with (self-reported, unverified). Use a nickname, not your real name.", "Your details are kept only in the server's memory while your session is active and are deleted afterwards. Messages are relayed live between two people and are not stored or recorded. Your browser remembers your form entries locally on your device to save you retyping.", "Your IP address is used in memory only for rate limiting and abuse prevention and is never shown to other users or written to logs by the app.", "A random token in your browser keeps your session and lets blocks work (the server only keeps a salted hash, and clears it after inactivity). Blocks last 24 hours.", "If you press Report, we save the category, your optional note, the time, two short anonymous hashes and the reported person\'s nickname/age/gender/purpose, for moderation review. We do not save the conversation.", "This is a template; have it reviewed for GDPR/CCPA and local rules before public launch."]],
  safety: ["Safety tips", ["Use a nickname, not your real name. Never share your address, school, workplace, phone or social handles. Everything others see about you is self-reported and unverified, and so is what you see about them.", "Don't click links from strangers.", "Skip, Block or Report anyone who makes you uncomfortable. You can leave any time.", "If you are in danger, contact local emergency services."]],
} as const;
export default function SafetyModal({ kind, onClose }: { kind: keyof typeof TEXT; onClose: () => void }) {
  const [title, items] = TEXT[kind];
  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onClick={onClose} role="dialog" aria-modal>
      <div className="bg-panel border border-line rounded-2xl p-6 max-w-md w-full max-h-[85vh] overflow-auto space-y-3" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-xl font-bold">{title}</h2>
        <ul className="text-sm text-zinc-300 space-y-2 list-disc pl-5">{items.map((i) => <li key={i}>{i}</li>)}</ul>
        <button onClick={onClose} className="w-full bg-accent text-black font-semibold rounded-xl py-2.5">Close</button>
      </div>
    </div>
  );
}
