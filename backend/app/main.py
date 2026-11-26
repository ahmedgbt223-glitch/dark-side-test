import hmac
import json
import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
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
