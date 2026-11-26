import os


def _list(name: str, default: str) -> list[str]:
    return [x.strip() for x in os.getenv(name, default).split(",") if x.strip()]


ALLOWED_ORIGINS = _list("ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173,http://localhost:8000")
# Set to "1" only when running behind a trusted reverse proxy (nginx/Caddy/Render/Fly) that sets X-Forwarded-For.
TRUST_PROXY = os.getenv("TRUST_PROXY", "0") == "1"
MAX_CONN_PER_IP = int(os.getenv("MAX_CONN_PER_IP", "8"))
MAX_MESSAGE_LEN = int(os.getenv("MAX_MESSAGE_LEN", "1000"))
RECONNECT_GRACE_S = float(os.getenv("RECONNECT_GRACE_S", "20"))
BLOCK_TTL_S = int(os.getenv("BLOCK_TTL_S", str(24 * 3600)))
TOPIC_FALLBACK_S = float(os.getenv("TOPIC_FALLBACK_S", "8"))
MATCH_TICK_S = float(os.getenv("MATCH_TICK_S", "0.5"))
REPORT_LOG = os.getenv("REPORT_LOG", "reports.jsonl")
STATIC_DIR = os.getenv("STATIC_DIR", "../frontend/dist")
SERVER_SALT = os.getenv("SERVER_SALT", "") or os.urandom(16).hex()
# Temporary restriction after repeated moderation strikes
STRIKE_LIMIT = int(os.getenv("STRIKE_LIMIT", "3"))
RESTRICT_S = int(os.getenv("RESTRICT_S", "300"))
REMATCH_FALLBACK_S = float(os.getenv("REMATCH_FALLBACK_S", "6"))
REMATCH_COOLDOWN_S = float(os.getenv("REMATCH_COOLDOWN_S", "30"))
CONNECT_BURST = int(os.getenv("CONNECT_BURST", "20"))  # new connections per minute per IP
ACCESS_CODE = os.getenv("ACCESS_CODE", "")  # if set, the WebSocket requires ?code=<ACCESS_CODE> (private test mode)
