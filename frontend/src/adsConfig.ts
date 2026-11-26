// Ad slots. No ad network is integrated. To add one later, put its tag/snippet loader in
// index.html and set `network` per slot (or render the network's <ins> element in AdSlot).
// Slots are reserved, labelled "Advertisement", and never overlap chat controls.
//
// IMPORTANT: Google AdSense policy forbids ads on screens whose primary focus is private
// communication (live chats). So `chat` is OFF by default; ads live on landing/searching screens.
export type SlotId = "landing" | "searching" | "chat";
export const ADS: Record<SlotId, { enabled: boolean; w: number; h: number }> = {
  landing: { enabled: true, w: 320, h: 100 },
  searching: { enabled: true, w: 320, h: 250 },
  chat: { enabled: false, w: 320, h: 50 },
};
// Show a visible "Ad space" placeholder when no network is connected (set false in production
// until a network is configured, to collapse the space).
export const SHOW_PLACEHOLDER = (import.meta as any).env.VITE_SHOW_AD_PLACEHOLDER !== "0";
