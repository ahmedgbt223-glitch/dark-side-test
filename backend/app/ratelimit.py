import time


class Bucket:
    """Token bucket: `capacity` events, refilled at `per_s` tokens/second."""

    def __init__(self, capacity: float, per_s: float):
        self.capacity, self.per_s = capacity, per_s
        self.tokens, self.t = capacity, time.monotonic()

    def allow(self, cost: float = 1.0) -> bool:
        now = time.monotonic()
        self.tokens = min(self.capacity, self.tokens + (now - self.t) * self.per_s)
        self.t = now
        if self.tokens >= cost:
            self.tokens -= cost
            return True
        return False
