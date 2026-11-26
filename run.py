"""Start the Dark side server from the repo root (used by Railway)."""
import os
import sys

import uvicorn

HERE = os.path.dirname(os.path.abspath(__file__))
BACKEND = os.path.join(HERE, "backend")
os.chdir(BACKEND)
sys.path.insert(0, BACKEND)

if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8000"))
    uvicorn.run("app.main:app", host="0.0.0.0", port=port,
                proxy_headers=True, forwarded_allow_ips="*", log_level="info")
