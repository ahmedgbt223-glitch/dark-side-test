const FAQ = [
  ["Do I need an account?", "No account, email or password. You enter a nickname, age, gender and why you are here, then press Start."],
  ["What does my partner see?", "Only the nickname, age, gender and purpose you typed, plus your messages. It is self-reported and not verified, for you and for them. Your IP or any account detail is never shown. Use a nickname, not your real name."],
  ["Is anything stored?", "No chat history is stored. Your details live only in server memory while you are connected, unless someone reports you, in which case they are kept with the report for review. See Privacy."],
  ["What does Skip do?", "It ends the chat right away and finds you someone new. Your partner is told the chat ended."],
  ["Someone is bothering me", "Press Report or Block. You leave immediately and won't be matched with them again for 24 hours."],
];
export default function FAQSection() {
  return (
    <section className="w-full max-w-xl mx-auto px-4 py-8 space-y-2">
      <h2 className="text-lg font-semibold mb-3">FAQ</h2>
      {FAQ.map(([q, a]) => (
        <details key={q} className="bg-panel border border-line rounded-xl px-4 py-3"><summary className="cursor-pointer font-medium">{q}</summary><p className="text-sm text-zinc-400 mt-2">{a}</p></details>
      ))}
    </section>
  );
}
