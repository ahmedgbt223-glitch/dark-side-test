import { ADS, SHOW_PLACEHOLDER, SlotId } from "../adsConfig";
export default function AdSlot({ slot }: { slot: SlotId }) {
  const c = ADS[slot];
  if (!c.enabled) return null;
  return (
    <aside aria-label="Advertisement" data-ad-slot={slot} className="mx-auto my-3 max-w-full" style={{ width: c.w, minHeight: c.h }}>
      <div className="text-[10px] uppercase tracking-wider text-zinc-600 text-center mb-0.5">Advertisement</div>
      <div id={`ad-${slot}`} className="rounded-lg border border-dashed border-line text-zinc-600 text-xs flex items-center justify-center" style={{ height: c.h }}>
        {SHOW_PLACEHOLDER ? `Ad space ${c.w}×${c.h}` : null}
      </div>
    </aside>
  );
}
