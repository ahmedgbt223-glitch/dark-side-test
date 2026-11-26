"""Root-level shim so `uvicorn app.main:app` also works when started from the repo root.

The real package lives in backend/app. This points the package path there and
switches the working directory to backend/ (the app expects relative paths from there).
"""
import os

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_BACKEND = os.path.join(_ROOT, "backend")
__path__ = [os.path.join(_BACKEND, "app")]
os.chdir(_BACKEND)
