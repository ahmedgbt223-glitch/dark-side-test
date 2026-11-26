"""Server-authoritative matchmaking + room engine (single process, asyncio).

All state transitions happen on the event loop without awaiting between check and
mutation, plus a global lock for matching, so races (double start, double skip,
cancel-vs-match) are impossible within a process. Redis can replace the in-memory
stores for horizontal scale (see docs/DEPLOYMENT.md)."""
import asyncio
import hashlib
import hmac
import json
import logging
import secrets
import time
from dataclasses import dataclass, field

from . import config, moderation
from .ratelimit import Bucket

log = logging.getLogger("anonchat")

IDLE, SEARCHING, CHATTING = "idle", "searching", "chatting"


@dataclass
class Session:
    sid: str  # random per-connection-token id; never shown to peers
    ws: object | None = None
    state: str = IDLE
    profile: dict | None = None  # {name, age, gender, purpose}: self-reported, in memory only
    topics: set = field(default_factory=set)
    lang: str = ""
    room: "Room | None" = None
    queued_at: float = 0.0
    ip: str = ""
    blocked: dict = field(default_factory=dict)  # partner sid -> expiry
    recent: dict = field(default_factory=dict)  # partner sid -> time (no instant rematch)
    history: list = field(default_factory=list)
    strikes: int = 0
    restricted_until: float = 0.0
    grace_task: asyncio.Task | None = None
    b_msg: Bucket = field(default_factory=lambda: Bucket(6, 2))
    b_start: Bucket = field(default_factory=lambda: Bucket(8, 8 / 60))
    b_skip: Bucket = field(default_factory=lambda: Bucket(6, 6 / 60))
    b_typing: Bucket = field(default_factory=lambda: Bucket(6, 2))
    b_report: Bucket = field(default_factory=lambda: Bucket(3, 3 / 60))
    last_seen: float = field(default_factory=time.monotonic)


@dataclass
class Room:
    id: str
    a: Session
    b: Session
    active: bool = True

    def other(self, s: Session) -> Session:
        return self.b if s is self.a else self.a


class Engine:
    def __init__(self):
        self.sessions: dict[str, Session] = {}
        self.queue: list[Session] = []
        self.rooms: dict[str, Room] = {}
        self.lock = asyncio.Lock()
        self.ip_conns: dict[str, int] = {}
        self.ip_connect_bucket: dict[str, Bucket] = {}
        self._tick: asyncio.Task | None = None

    # ---------- lifecycle ----------
    def start_background(self):
        if not self._tick:
            self._tick = asyncio.create_task(self._ticker())

    async def _ticker(self):
        while True:
            await asyncio.sleep(config.MATCH_TICK_S)
            try:
                await self.match_pass()
                self._gc()
            except Exception:
                log.exception("ticker error")

    def _gc(self):
        now = time.monotonic()
        for sid, s in list(self.sessions.items()):
            if s.ws is None and s.state == IDLE and s.grace_task is None and now - s.last_seen > 60:
                s.profile = None
                self.sessions.pop(sid, None)
        for ip in [k for k, b in self.ip_connect_bucket.items() if b.tokens >= b.capacity]:
            if self.ip_conns.get(ip, 0) == 0:
                self.ip_connect_bucket.pop(ip, None)

    def allow_connect(self, ip: str) -> bool:
        if self.ip_conns.get(ip, 0) >= config.MAX_CONN_PER_IP:
            return False
        b = self.ip_connect_bucket.setdefault(ip, Bucket(config.CONNECT_BURST, config.CONNECT_BURST / 60))
        return b.allow()

    def sid_for(self, token: str) -> str:
        # Token is a client-generated secret; we only keep an HMAC of it (not reversible).
        return hmac.new(config.SERVER_SALT.encode(), token.encode(), hashlib.sha256).hexdigest()[:24]

    async def attach(self, token: str, ws, ip: str) -> Session:
        sid = self.sid_for(token)
        s = self.sessions.get(sid)
        if s is None:
            s = Session(sid=sid)
            self.sessions[sid] = s
        old = s.ws
        s.ws, s.ip = ws, ip
        self.ip_conns[ip] = self.ip_conns.get(ip, 0) + 1
        s.last_seen = time.monotonic()
        if s.grace_task:
            s.grace_task.cancel()
            s.grace_task = None
        if old is not None and old is not ws:  # second tab/stale socket: close the old one
            try:
                await old.close(code=4001)
            except Exception:
                pass
        # resume
        if s.state == CHATTING and s.room and s.room.active:
            await self.send(s, {"type": "matched", "room": s.room.id, "resumed": True,
                                "partner": self.public_profile(s.room.other(s)), "status": "available"})
        elif s.state == SEARCHING:
            await self.send(s, {"type": "searching"})
        else:
            await self.send(s, {"type": "ready"})
        await self.broadcast_online()
        return s

    async def detach(self, s: Session, ws, ip: str):
        self.ip_conns[ip] = max(0, self.ip_conns.get(ip, 1) - 1)
        if s.ws is not ws:  # replaced by newer socket
            return
        s.ws = None
        s.last_seen = time.monotonic()
        if s.state == SEARCHING:
            self._dequeue(s)
            s.state = IDLE
        elif s.state == CHATTING:
            s.grace_task = asyncio.create_task(self._grace(s))
        await self.broadcast_online()

    async def _grace(self, s: Session):
        try:
            await asyncio.sleep(config.RECONNECT_GRACE_S)
        except asyncio.CancelledError:
            return
        s.grace_task = None
        if s.ws is None and s.state == CHATTING:
            await self.end_room(s.room, reason="disconnected", leaver=s)

    # ---------- sending ----------
    async def send(self, s: Session, msg: dict):
        if s.ws is None:
            return
        try:
            await s.ws.send_text(json.dumps(msg))
        except Exception:
            pass

    def online_count(self) -> int:
        return sum(1 for s in self.sessions.values() if s.ws is not None)

    async def broadcast_online(self):
        n = self.online_count()
        for s in list(self.sessions.values()):
            await self.send(s, {"type": "online", "count": n})

    @staticmethod
    def public_profile(s: Session) -> dict:
        p = s.profile or {}
        return {"name": p.get("name", ""), "age": p.get("age"), "gender": p.get("gender", ""), "purpose": p.get("purpose", "")}

    # ---------- queue ----------
    def _dequeue(self, s: Session):
        try:
            self.queue.remove(s)
        except ValueError:
            pass

    GENDERS = {"male", "female", "nonbinary", "prefer_not"}

    @staticmethod
    def _clean(v, n: int) -> str:
        v = "".join(ch for ch in str(v or "") if ch.isprintable() and ch not in "<>&\"`")
        return " ".join(v.split())[:n]

    def validate_profile(self, p):
        """Returns (profile, None) or (None, (code, message)). Server-side; never trust the client."""
        if not isinstance(p, dict):
            return None, ("profile_required", "Enter your name, age, gender and purpose to start.")
        name, purpose = self._clean(p.get("name"), 24), self._clean(p.get("purpose"), 80)
        gender = str(p.get("gender") or "")
        try:
            age = int(p.get("age"))
        except (TypeError, ValueError):
            age = None
        if not name or not purpose or gender not in self.GENDERS or age is None:
            return None, ("profile_required", "Enter your name, age, gender and purpose to start.")
        if age < 18:
            return None, ("under_age", "You must be 18 or older to use Dark side.")
        if age > 99:
            return None, ("profile_required", "Enter a valid age.")
        return {"name": name, "age": age, "gender": gender, "purpose": purpose}, None

    async def start(self, s: Session, topics, lang, accepted: bool, profile=None):
        if not accepted:
            return await self.send(s, {"type": "error", "code": "age_gate", "message": "You must confirm you are 18+ and accept the rules."})
        if time.time() < s.restricted_until:
            return await self.send(s, {"type": "error", "code": "restricted", "message": "You are temporarily restricted for spam. Try again later.",
                                      "retry_after": int(s.restricted_until - time.time())})
        prof, err = self.validate_profile(profile)
        if err:
            return await self.send(s, {"type": "error", "code": err[0], "message": err[1]})
        if s.state != IDLE:  # duplicate request guard
            return await self.send(s, {"type": "searching"} if s.state == SEARCHING else {"type": "error", "code": "busy", "message": "Already in a chat."})
        if not s.b_start.allow():
            return await self.send(s, {"type": "error", "code": "rate_limited", "message": "Too many searches. Slow down."})
        s.profile = prof
        s.topics = {str(t).strip().lower()[:24] for t in (topics or []) if str(t).strip()}
        s.topics = set(list(s.topics)[:5])
        s.lang = str(lang or "")[:8]
        await self._enqueue(s)

    async def _enqueue(self, s: Session):
        if s in self.queue:
            return
        s.state, s.queued_at = SEARCHING, time.monotonic()
        self.queue.append(s)
        await self.send(s, {"type": "searching"})
        await self.match_pass()

    async def cancel(self, s: Session):
        if s.state == SEARCHING:
            self._dequeue(s)
            s.state = IDLE
        await self.send(s, {"type": "stopped"})

    def _eligible(self, a: Session, b: Session, now: float) -> bool:
        if a is b or a.ws is None or b.ws is None:
            return False
        if a.state != SEARCHING or b.state != SEARCHING:
            return False
        if a.room or b.room:
            return False
        t = time.time()
        if a.blocked.get(b.sid, 0) > t or b.blocked.get(a.sid, 0) > t:
            return False
        if a.lang and b.lang and a.lang != b.lang:
            return False
        if t - a.recent.get(b.sid, 0) < config.REMATCH_COOLDOWN_S or t - b.recent.get(a.sid, 0) < config.REMATCH_COOLDOWN_S:
            # no instant rematch, but if nobody else shows up the pair may meet again after a short wait
            if min(now - a.queued_at, now - b.queued_at) < config.REMATCH_FALLBACK_S:
                return False
        if a.topics and b.topics and not (a.topics & b.topics):
            # topics are a preference: fall back to anyone after TOPIC_FALLBACK_S
            if min(now - a.queued_at, now - b.queued_at) < config.TOPIC_FALLBACK_S:
                return False
        return True

    async def match_pass(self):
        async with self.lock:
            now = time.monotonic()
            self.queue = [q for q in self.queue if q.ws is not None and q.state == SEARCHING]
            # longest waiters first; prefer shared-topic partner
            for a in list(self.queue):
                if a.state != SEARCHING:
                    continue
                best, best_score = None, -1
                for b in self.queue:
                    if not self._eligible(a, b, now):
                        continue
                    score = len(a.topics & b.topics)
                    if score > best_score:
                        best, best_score = b, score
                if best:
                    await self._make_room(a, best)

    async def _make_room(self, a: Session, b: Session):
        self._dequeue(a)
        self._dequeue(b)
        room = Room(id=secrets.token_urlsafe(12), a=a, b=b)
        self.rooms[room.id] = room
        for s, o in ((a, b), (b, a)):
            s.state, s.room = CHATTING, room
            s.recent[o.sid] = time.time()
            s.history = []
        shared = sorted(a.topics & b.topics)
        for s in (a, b):
            await self.send(s, {"type": "matched", "room": room.id, "shared_topics": shared,
                                "partner": self.public_profile(room.other(s)), "status": "available"})

    # ---------- room ----------
    async def end_room(self, room: Room | None, reason: str, leaver: Session, auto_requeue_other: bool = True):
        """Terminate room exactly once; notify partner; partner auto-returns to matchmaking."""
        if room is None or not room.active:
            return
        room.active = False
        self.rooms.pop(room.id, None)
        other = room.other(leaver)
        for s in (leaver, other):
            if s.room is room:
                s.room, s.state = None, IDLE
                if s.grace_task and s is not leaver:
                    pass
        await self.send(other, {"type": "partner_left", "reason": reason})
        if auto_requeue_other and other.ws is not None and time.time() >= other.restricted_until:
            await self._enqueue(other)

    async def skip(self, s: Session):
        if s.state != CHATTING or not s.room or not s.room.active:
            return await self.send(s, {"type": "error", "code": "not_in_chat", "message": "No active chat to skip."})
        if not s.b_skip.allow():
            return await self.send(s, {"type": "error", "code": "rate_limited", "message": "Skipping too fast. Please wait a moment."})
        room = s.room
        await self.end_room(room, "skipped", s)
        await self._enqueue(s)  # skipper immediately searches again

    async def stop(self, s: Session):
        if s.state == CHATTING and s.room:
            await self.end_room(s.room, "stopped", s)
        elif s.state == SEARCHING:
            self._dequeue(s)
            s.state = IDLE
        await self.send(s, {"type": "stopped"})

    async def message(self, s: Session, text: str):
        room = s.room
        if s.state != CHATTING or room is None or not room.active or room.id not in self.rooms:
            return await self.send(s, {"type": "error", "code": "not_in_chat", "message": "This conversation has ended."})
        text = (text or "").strip()
        if not text:
            return
        if len(text) > config.MAX_MESSAGE_LEN:
            return await self.send(s, {"type": "error", "code": "too_long", "message": f"Max {config.MAX_MESSAGE_LEN} characters."})
        if not s.b_msg.allow():
            return await self.send(s, {"type": "error", "code": "rate_limited", "message": "You're sending messages too fast."})
        reason = moderation.check_text(text, s.history)
        s.history = (s.history + [text])[-5:]
        if reason:
            s.strikes += 1
            if s.strikes >= config.STRIKE_LIMIT:
                s.strikes = 0
                s.restricted_until = time.time() + config.RESTRICT_S
                await self.send(s, {"type": "error", "code": "restricted", "message": "Temporarily restricted for spam.", "retry_after": config.RESTRICT_S})
                await self.end_room(room, "skipped", s)
                return
            return await self.send(s, {"type": "error", "code": "blocked_content", "message": "Message blocked as spam."})
        other = room.other(s)
        await self.send(other, {"type": "message", "text": text})
        await self.send(s, {"type": "sent", "text": text})

    async def typing(self, s: Session, on: bool):
        room = s.room
        if s.state == CHATTING and room and room.active and s.b_typing.allow():
            await self.send(room.other(s), {"type": "typing", "on": bool(on)})

    async def block(self, s: Session):
        if s.state != CHATTING or not s.room:
            return await self.send(s, {"type": "error", "code": "not_in_chat", "message": "Nobody to block."})
        o = s.room.other(s)
        s.blocked[o.sid] = time.time() + config.BLOCK_TTL_S
        await self.send(s, {"type": "blocked"})
        await self.skip_force(s)

    async def skip_force(self, s: Session):
        await self.end_room(s.room, "skipped", s)
        await self._enqueue(s)

    async def report(self, s: Session, category: str, note: str):
        cats = {"harassment", "offensive", "spam", "sexual", "threats", "other"}
        if s.state != CHATTING or not s.room:
            return await self.send(s, {"type": "error", "code": "not_in_chat", "message": "Nobody to report."})
        if not s.b_report.allow():
            return await self.send(s, {"type": "error", "code": "rate_limited", "message": "Too many reports."})
        if category not in cats:
            category = "other"
        o = s.room.other(s)
        # Minimal data: category, time, short salted-hash ids. No message content, no IP.
        rec = {"t": int(time.time()), "category": category, "note": str(note or "")[:300],
               "reported": o.sid[:10], "reporter": s.sid[:10],
               "reported_profile": self.public_profile(o)}  # kept for moderation review only
        try:
            with open(config.REPORT_LOG, "a") as f:
                f.write(json.dumps(rec) + "\n")
        except OSError:
            log.exception("report log failed")
        log.info("report category=%s", category)
        s.blocked[o.sid] = time.time() + config.BLOCK_TTL_S  # reporting also blocks
        await self.send(s, {"type": "reported"})
        await self.skip_force(s)

    async def handle(self, s: Session, data: dict):
        s.last_seen = time.monotonic()
        t = data.get("type")
        if t == "start":
            await self.start(s, data.get("topics"), data.get("lang"), bool(data.get("accepted")), data.get("profile"))
        elif t == "cancel":
            await self.cancel(s)
        elif t == "message":
            await self.message(s, data.get("text"))
        elif t == "typing":
            await self.typing(s, data.get("on"))
        elif t == "skip":
            await self.skip(s)
        elif t == "stop":
            await self.stop(s)
        elif t == "block":
            await self.block(s)
        elif t == "report":
            await self.report(s, data.get("category"), data.get("note"))
        elif t == "ping":
            await self.send(s, {"type": "pong"})
        else:
            await self.send(s, {"type": "error", "code": "bad_request", "message": "Unknown message."})
