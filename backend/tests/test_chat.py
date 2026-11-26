"""Integration tests against a real uvicorn server with real WebSocket clients (no mocks)."""
import asyncio, json, os, socket, subprocess, sys, time, tempfile
import pytest, websockets

PORT = None
OPEN = []


def free_port():
    s = socket.socket(); s.bind(("127.0.0.1", 0)); p = s.getsockname()[1]; s.close(); return p


@pytest.fixture(scope="module")
def server():
    port = free_port()
    env = dict(os.environ, RECONNECT_GRACE_S="2", TOPIC_FALLBACK_S="1.5", RESTRICT_S="3",
               REPORT_LOG=tempfile.mktemp(), MAX_CONN_PER_IP="500", CONNECT_BURST="5000", REMATCH_COOLDOWN_S="30", STATIC_DIR="/nonexistent")
    p = subprocess.Popen([sys.executable, "-m", "uvicorn", "app.main:app", "--port", str(port)], env=env,
                         cwd=os.path.dirname(os.path.dirname(__file__)), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(50):
        try:
            socket.create_connection(("127.0.0.1", port), 0.2).close(); break
        except OSError:
            time.sleep(0.2)
    yield port, env["REPORT_LOG"]
    p.terminate()


class C:
    def __init__(self, port, token=None):
        self.url = f"ws://127.0.0.1:{port}/ws?token={token or os.urandom(12).hex()}"
        self.token = self.url.split("token=")[1]
        self.port = port
        self.log = []

    async def __aenter__(self):
        self.ws = await websockets.connect(self.url); OPEN.append(self); return self

    async def __aexit__(self, *a):
        await self.ws.close()

    async def send(self, **m):
        await self.ws.send(json.dumps(m))

    async def recv(self, typ, timeout=5):
        end = time.time() + timeout
        while time.time() < end:
            try:
                m = json.loads(await asyncio.wait_for(self.ws.recv(), max(0.05, end - time.time())))
            except asyncio.TimeoutError:
                break
            self.log.append(m)
            if m["type"] == typ:
                return m
        raise AssertionError(f"no {typ}; got {[x['type'] for x in self.log]}")

    async def none(self, typ, timeout=1.0):
        end = time.time() + timeout
        while time.time() < end:
            try:
                m = json.loads(await asyncio.wait_for(self.ws.recv(), max(0.05, end - time.time())))
            except asyncio.TimeoutError:
                return
            self.log.append(m)
            if m["type"] == typ:
                raise AssertionError(f"unexpected {m}")

    async def start(self, **kw):
        kw.setdefault("profile", {"name": "User" + self.token[:4], "age": 25, "gender": "male", "purpose": "just chatting"})
        await self.send(type="start", accepted=True, **kw)


async def pair(port):
    a, b = await C(port).__aenter__(), await C(port).__aenter__()
    await a.start(); await b.start()
    await a.recv("matched"); await b.recv("matched")
    return a, b


def run(c):
    async def w():
        try:
            await c
        finally:
            for x in OPEN:
                try: await x.ws.close()
                except Exception: pass
            OPEN.clear()
            await asyncio.sleep(0.3)
    return asyncio.run(w())


def test_basic_match_and_messages(server):
    async def t():
        a, b = await pair(server[0])
        await a.send(type="message", text="hello B")
        assert (await b.recv("message"))["text"] == "hello B"
        await b.send(type="message", text="hi A")
        assert (await a.recv("message"))["text"] == "hi A"
        await a.send(type="typing", on=True)
        assert (await b.recv("typing"))["on"] is True
    run(t())


def test_age_gate_required(server):
    async def t():
        async with C(server[0]) as a:
            await a.send(type="start", accepted=False)
            assert (await a.recv("error"))["code"] == "age_gate"
    run(t())


def test_skip(server):
    async def t():
        a, b = await pair(server[0])
        await a.send(type="skip")
        assert (await b.recv("partner_left"))["reason"] == "skipped"
        await a.recv("searching")
        await b.recv("searching")  # auto requeue
        # nobody can message the old room
        await a.send(type="message", text="ghost")
        assert (await a.recv("error"))["code"] == "not_in_chat"
        await b.send(type="stop"); await b.recv("stopped")
        await b.send(type="message", text="ghost")
        assert (await b.recv("error"))["code"] == "not_in_chat"
        # skipper is not instantly rematched with the same partner
        await a.none("matched", 1.0)
    run(t())


def test_double_skip_race(server):
    async def t():
        a, b = await pair(server[0])
        await a.send(type="skip"); await b.send(type="skip")
        await asyncio.sleep(0.5)
        # both end up searching at most once each, no crash, no active room
        await a.send(type="message", text="x"); await b.send(type="message", text="x")
        await a.recv("error"); await b.recv("error")
    run(t())


def test_cancel_matchmaking(server):
    async def t():
        a = await C(server[0]).__aenter__()
        await a.start(); await a.recv("searching")
        await a.send(type="cancel"); await a.recv("stopped")
        async with C(server[0]) as b:
            await b.start(); await b.recv("searching")
            await a.none("matched", 1.2)
            await b.none("matched", 0.1)
    run(t())


def test_duplicate_start_no_double_room(server):
    async def t():
        a = await C(server[0]).__aenter__()
        await a.start(); await a.start(); await a.start()
        async with C(server[0]) as b:
            await b.start()
            await a.recv("matched"); await b.recv("matched")
            await a.none("matched", 0.8)
    run(t())


def test_disconnect_notifies_after_grace(server):
    async def t():
        a, b = await pair(server[0])
        await a.ws.close()
        m = await b.recv("partner_left", timeout=6)
        assert m["reason"] == "disconnected"
    run(t())


def test_reconnect_within_grace_resumes(server):
    async def t():
        a, b = await pair(server[0])
        tok = a.token
        await a.ws.close()
        await asyncio.sleep(0.5)
        a2 = await C(server[0], tok).__aenter__()
        m = await a2.recv("matched"); assert m.get("resumed")
        await a2.send(type="message", text="back")
        assert (await b.recv("message"))["text"] == "back"
        await b.none("partner_left", 2.5)
    run(t())


def test_block_prevents_rematch(server):
    async def t():
        a, b = await pair(server[0])
        await a.send(type="block"); await a.recv("blocked")
        await b.recv("partner_left")
        await a.none("matched", 1.5)  # b is searching, a is searching, but blocked
    run(t())


def test_report_logs_and_leaves(server):
    async def t():
        a, b = await pair(server[0])
        await a.send(type="report", category="harassment", note="rude")
        await a.recv("reported"); await b.recv("partner_left")
        assert "harassment" in open(server[1]).read()
    run(t())


def test_rate_limit_messages(server):
    async def t():
        a, b = await pair(server[0])
        for i in range(15):
            await a.send(type="message", text=f"m{i}")
        await a.recv("error")
        assert any(m.get("code") == "rate_limited" for m in a.log)
    run(t())


def test_spam_restriction(server):
    async def t():
        a, b = await pair(server[0])
        for _ in range(3):
            await a.send(type="message", text="aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")
            await asyncio.sleep(0.05)
        await b.recv("partner_left")
        await a.start()
        await a.none('zzz', 1.0)
        codes = [m.get("code") for m in a.log if m["type"] == "error"]
        assert "restricted" in codes
        assert not any(m["type"] == "searching" for m in a.log[-2:])
    run(t())


def test_max_length_and_bad_json(server):
    async def t():
        a, b = await pair(server[0])
        await a.send(type="message", text="x" * 1500)
        assert (await a.recv("error"))["code"] == "too_long"
        await a.ws.send("not json")
        assert (await a.recv("error"))["code"] == "bad_request"
    run(t())


def test_no_identity_leak(server):
    async def t():
        a, b = await pair(server[0])
        await a.send(type="message", text="yo")
        m = await b.recv("message")
        assert set(m.keys()) == {"type", "text"}
        assert not any("127.0.0.1" in json.dumps(x) for x in b.log)
    run(t())


def test_many_concurrent_pairs(server):
    async def t():
        cs = [await C(server[0]).__aenter__() for _ in range(20)]
        for c in cs: await c.start()
        rooms = []
        for c in cs: rooms.append((await c.recv("matched", 8))["room"])
        from collections import Counter
        assert all(v == 2 for v in Counter(rooms).values()) and len(set(rooms)) == 10
    run(t())


def test_profile_required_and_validated(server):
    async def t():
        async with C(server[0]) as a:
            await a.send(type="start", accepted=True)
            assert (await a.recv("error"))["code"] == "profile_required"
            for bad in ({"name": "", "age": 20, "gender": "male", "purpose": "x"},
                        {"name": "Z", "age": "abc", "gender": "male", "purpose": "x"},
                        {"name": "Z", "age": 20, "gender": "alien", "purpose": "x"},
                        {"name": "Z", "age": 20, "gender": "male", "purpose": ""},
                        {"name": "Z", "age": 150, "gender": "male", "purpose": "x"}):
                await a.send(type="start", accepted=True, profile=bad)
                assert (await a.recv("error"))["code"] == "profile_required"
            await a.none("searching", 0.3)
    run(t())


def test_under_18_rejected(server):
    async def t():
        async with C(server[0]) as a:
            for age in (17, 0, -5, "17"):
                await a.send(type="start", accepted=True, profile={"name": "Kid", "age": age, "gender": "male", "purpose": "play"})
                assert (await a.recv("error"))["code"] in ("under_age",)
            await a.none("searching", 0.3)
            await a.send(type="start", accepted=True, profile={"name": "Adult", "age": 18, "gender": "female", "purpose": "talk"})
            await a.recv("searching")
    run(t())


def test_mutual_profile_display(server):
    async def t():
        a, b = await C(server[0]).__aenter__(), await C(server[0]).__aenter__()
        await a.start(profile={"name": "Sara", "age": 31, "gender": "female", "purpose": "practice English"})
        await b.start(profile={"name": "Omar", "age": 22, "gender": "male", "purpose": "make friends"})
        ma, mb = await a.recv("matched"), await b.recv("matched")
        assert ma["partner"] == {"name": "Omar", "age": 22, "gender": "male", "purpose": "make friends"}
        assert mb["partner"] == {"name": "Sara", "age": 31, "gender": "female", "purpose": "practice English"}
        assert ma["status"] == mb["status"] == "available"
    run(t())


def test_html_injection_sanitized(server):
    async def t():
        a, b = await C(server[0]).__aenter__(), await C(server[0]).__aenter__()
        evil = {"name": "<img src=x onerror=alert(1)>Bob", "age": 30, "gender": "male", "purpose": "<script>alert(1)</script> hi"}
        await a.start(profile=evil)
        await b.start()
        mb = await b.recv("matched")
        blob = json.dumps(mb["partner"])
        assert "<" not in blob and ">" not in blob
    run(t())


def test_profile_not_in_health_or_leaked_to_queue(server):
    import urllib.request
    async def t():
        async with C(server[0]) as a:
            await a.start(profile={"name": "SecretName", "age": 40, "gender": "male", "purpose": "secret purpose"})
            await a.recv("searching")
            body = urllib.request.urlopen(f"http://127.0.0.1:{server[0]}/api/health").read().decode()
            assert "SecretName" not in body
    run(t())


def test_access_code_gate():
    port = free_port()
    env = dict(os.environ, ACCESS_CODE="sesame", STATIC_DIR="/nonexistent", REPORT_LOG=tempfile.mktemp())
    p = subprocess.Popen([sys.executable, "-m", "uvicorn", "app.main:app", "--port", str(port)], env=env,
                         cwd=os.path.dirname(os.path.dirname(__file__)), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(50):
            try: socket.create_connection(("127.0.0.1", port), 0.2).close(); break
            except OSError: time.sleep(0.2)
        import urllib.request
        assert json.loads(urllib.request.urlopen(f"http://127.0.0.1:{port}/api/gate").read())["required"] is True
        r = urllib.request.urlopen(f"http://127.0.0.1:{port}/robots.txt"); assert b"Disallow: /" in r.read()
        async def t():
            tok = os.urandom(12).hex()
            for url in (f"ws://127.0.0.1:{port}/ws?token={tok}", f"ws://127.0.0.1:{port}/ws?token={tok}&code=wrong"):
                try:
                    async with websockets.connect(url) as w:
                        await w.recv()
                    assert False, "connected without code"
                except (websockets.exceptions.InvalidStatus, websockets.exceptions.ConnectionClosed):
                    pass
            async with websockets.connect(f"ws://127.0.0.1:{port}/ws?token={tok}&code=sesame") as w:
                assert json.loads(await w.recv())["type"] == "ready"
        asyncio.run(t())
    finally:
        p.terminate()
