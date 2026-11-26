export default function Logo({ size = 28 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2 font-bold tracking-tight">
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden><circle cx="16" cy="16" r="15" fill="#14141f" stroke="#a78bfa" strokeWidth="1.5" /><path d="M20 5a11 11 0 1 0 0 22A9 9 0 0 1 20 5z" fill="#a78bfa" /></svg>
      <span style={{ fontSize: size * 0.8 }}>Dark <span className="text-accent">side</span></span>
    </span>
  );
}
