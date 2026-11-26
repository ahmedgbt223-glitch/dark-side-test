import asyncio
import hmac
import json
import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

from . import config
from .engine import Engine

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"), format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("anonchat")
engine = Engine()


@asynccontextmanager
async def lifespan(app):
    engine.start_background()
    yield


app = FastAPI(title="Anonymous Chat", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=config.ALLOWED_ORIGINS, allow_methods=["GET"], allow_headers=["*"])


@app.middleware("http")
async def noindex(request, call_next):
    resp = await call_next(request)
    resp.headers["X-Robots-Tag"] = "noindex, nofollow"
    return resp


@app.get("/robots.txt")
async def robots():
    from fastapi.responses import PlainTextResponse
    return PlainTextResponse("User-agent: *\nDisallow: /\n")


@app.get("/api/gate")
async def gate():
    return {"required": bool(config.ACCESS_CODE)}


@app.get("/api/health")
async def health():
    return {"ok": True, "online": engine.online_count(), "searching": len(engine.queue), "rooms": len(engine.rooms)}


def client_ip(ws: WebSocket) -> str:
    if config.TRUST_PROXY:
        xff = ws.headers.get("x-forwarded-for")
        if xff:
            return xff.split(",")[0].strip()
    return ws.client.host if ws.client else "unknown"


@app.websocket("/ws")
async def ws_endpoint(ws: WebSocket):
    # Origin check (WebSocket CORS equivalent). Non-browser clients send no Origin.
    origin = ws.headers.get("origin")
    if origin and origin not in config.ALLOWED_ORIGINS and "*" not in config.ALLOWED_ORIGINS:
        await ws.close(code=4403)
        return
    ip = client_ip(ws)
    token = ws.query_params.get("token", "")
    if not (16 <= len(token) <= 128) or not engine.allow_connect(ip):
        await ws.close(code=4429 if len(token) >= 16 else 4400)
        return
    if config.ACCESS_CODE and not hmac.compare_digest(ws.query_params.get("code", ""), config.ACCESS_CODE):
        await ws.close(code=4401)
        return
    await ws.accept()
    s = await engine.attach(token, ws, ip)
    try:
        while True:
            raw = await ws.receive_text()
            if len(raw) > 4096:
                await engine.send(s, {"type": "error", "code": "too_long", "message": "Payload too large."})
                continue
            try:
                data = json.loads(raw)
                if not isinstance(data, dict):
                    raise ValueError
            except ValueError:
                await engine.send(s, {"type": "error", "code": "bad_request", "message": "Invalid JSON."})
                continue
            await engine.handle(s, data)
    except WebSocketDisconnect:
        pass
    except Exception:
        log.exception("ws error")
    finally:
        await engine.detach(s, ws, ip)


# ---- HTTP fallback transport (Server-Sent Events + POST) for networks that block WebSockets ----
class StreamConn:
    """Looks like a WebSocket to the engine, but pushes into an SSE queue."""

    def __init__(self):
        self.q: asyncio.Queue = asyncio.Queue()
        self.closed = False

    async def send_text(self, text: str):
        if self.closed:
            raise RuntimeError("closed")
        self.q.put_nowait(text)

    async def close(self, code: int = 1000):
        self.closed = True
        self.q.put_nowait(None)


def _http_ip(request: Request) -> str:
    if config.TRUST_PROXY:
        xff = request.headers.get("x-forwarded-for")
        if xff:
            return xff.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def _http_check(request: Request, token: str, code: str):
    origin = request.headers.get("origin")
    if origin and origin not in config.ALLOWED_ORIGINS and "*" not in config.ALLOWED_ORIGINS:
        return JSONResponse({"error": "origin"}, status_code=403)
    if not (16 <= len(token) <= 128):
        return JSONResponse({"error": "bad token"}, status_code=400)
    if config.ACCESS_CODE and not hmac.compare_digest(code or "", config.ACCESS_CODE):
        return JSONResponse({"error": "code"}, status_code=401)
    return None


@app.get("/api/stream")
async def stream(request: Request, token: str = "", code: str = ""):
    bad = _http_check(request, token, code)
    if bad:
        return bad
    ip = _http_ip(request)
    if not engine.allow_connect(ip):
        return JSONResponse({"error": "rate"}, status_code=429)
    conn = StreamConn()
    s = await engine.attach(token, conn, ip)

    async def gen():
        try:
            yield ": open\n\n"
            while not conn.closed:
                try:
                    item = await asyncio.wait_for(conn.q.get(), timeout=15)
                except asyncio.TimeoutError:
                    if await request.is_disconnected():
                        break
                    yield ": ping\n\n"
                    continue
                if item is None:
                    break
                yield "data: " + item + "\n\n"
        finally:
            conn.closed = True
            await engine.detach(s, conn, ip)

    return StreamingResponse(gen(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no"})


@app.post("/api/send")
async def send(request: Request, token: str = "", code: str = ""):
    bad = _http_check(request, token, code)
    if bad:
        return bad
    s = engine.sessions.get(engine.sid_for(token))
    if s is None or not isinstance(s.ws, StreamConn):
        return JSONResponse({"error": "no stream"}, status_code=409)
    raw = (await request.body()).decode("utf-8", "replace")
    if len(raw) > 4096:
        await engine.send(s, {"type": "error", "code": "too_long", "message": "Payload too large."})
        return {"ok": True}
    try:
        data = json.loads(raw)
        if not isinstance(data, dict):
            raise ValueError
    except ValueError:
        await engine.send(s, {"type": "error", "code": "bad_request", "message": "Invalid JSON."})
        return {"ok": True}
    await engine.handle(s, data)
    return {"ok": True}


# Serve built frontend (single-origin deployment: HTTPS + WSS from one host)
_static = os.path.abspath(config.STATIC_DIR)
if os.path.isdir(_static):
    app.mount("/assets", StaticFiles(directory=os.path.join(_static, "assets")), name="assets")

    @app.get("/{path:path}")
    async def spa(path: str):
        f = os.path.join(_static, path)
        if path and os.path.isfile(f) and os.path.abspath(f).startswith(_static):
            return FileResponse(f)
        return FileResponse(os.path.join(_static, "index.html"))
