# Dark side - anonymous random chat

React + TypeScript + Vite + Tailwind frontend, FastAPI WebSocket backend. Server is authoritative for matchmaking, rooms, delivery. No accounts, no message storage.

## Run (dev)
    cd backend && pip install -r requirements.txt && uvicorn app.main:app --port 8000
    cd frontend && npm install && npm run dev     # http://localhost:5173 (proxies /ws to :8000)

## Run (single-origin production-style)
    cd frontend && npm install && npm run build
    cd ../backend && STATIC_DIR=../frontend/dist ALLOWED_ORIGINS=https://your.domain uvicorn app.main:app --host 0.0.0.0 --port 8000
Open from two devices on the same network at http://<host-ip>:8000 (localhost only works for the same machine).

## Tests
    cd backend && pytest -q tests          # 20 real-WebSocket integration tests against a live uvicorn
    cd e2e && npm i && node e2e.mjs        # 32 real-browser checks (Chrome, desktop + mobile viewport, two users)

## Config (env)
ALLOWED_ORIGINS, TRUST_PROXY=1 (behind proxy), SERVER_SALT (set a stable secret), MAX_CONN_PER_IP, CONNECT_BURST, MAX_MESSAGE_LEN, RECONNECT_GRACE_S, BLOCK_TTL_S, REPORT_LOG, RESTRICT_S, STRIKE_LIMIT. Frontend: VITE_WS_URL to point at a separate backend (wss://...).

## Layout
backend/app/engine.py (matchmaking, rooms, skip, block, report, rate limits), moderation.py (single hook for text moderation), main.py (WS + static). frontend/src/useChat.ts (WS client with auto reconnect), components/* (all spec components).

## Deployment (not done, needs owner approval)
1. A host with HTTPS and WebSocket support, one always-on process (Render/Fly/Railway/VPS + Caddy or nginx). 2. Build frontend, serve from backend (single origin = wss automatically). 3. Set ALLOWED_ORIGINS, SERVER_SALT, TRUST_PROXY=1. 4. Proxy must pass Upgrade headers and X-Forwarded-For. 5. Run ONE worker: state is in memory. For multiple instances, move queue/rooms/sessions to Redis pub/sub (not implemented). 6. Legal texts are templates; get them reviewed. 7. Stronger age assurance than a checkbox is required in some jurisdictions (not implemented).

## Profiles and ads
Users enter nickname, age (18+ enforced server-side), gender and purpose before searching; the partner sees them on match (labelled self-reported/unverified). Kept in server memory only; kept with a report if someone is reported. Fields are sanitized server-side (< > & quotes stripped) and rendered as text.
Ad slots: frontend/src/adsConfig.ts + components/AdSlot.tsx (labelled "Advertisement", reserved size, no network integrated). Slots on landing and searching screens; the live-chat slot is OFF by default because Google AdSense policy forbids ads on live-chat screens.

## Render (private test)
render.yaml defines one free web service. The built frontend (frontend/dist) is committed so Render only needs `pip install`. Set the ACCESS_CODE env var in the Render dashboard. Rebuild dist with `cd frontend && npm run build` before committing UI changes.
