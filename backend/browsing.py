"""What a channel has on YouTube, a page at a time. A list stays open for a while: YouTube only goes on from where it was,
so without that every page would ask for everything before it once more."""
import threading
import time

KEPT, FRESH, MOST = 600, 60, 30  # seconds that a list nobody goes on with stays open, seconds in which its beginning is not asked for again, lists at once


class _List:
    def __init__(self, entries, now):
        self.entries, self.seen, self.since, self.used, self.lock = entries, {}, now, now, threading.Lock()

    def page(self, start, n):
        with self.lock:
            while len(self.seen) < start + n:
                one = next(self.entries, None)
                if one is None:
                    break
                self.seen.setdefault(one['id'], one)
            return list(self.seen.values())[start:start + n]


class Pages:
    def __init__(self, begin):
        """`begin(key)` gives everything of that list, the newest first, one by one."""
        self.begin, self.open, self.lock = begin, {}, threading.Lock()

    def _list(self, key, anew):
        now = time.time()
        with self.lock:
            for k in [k for k, one in self.open.items() if now - one.used > KEPT]:
                del self.open[k]
            one = self.open.get(key)
            if one is None or anew and now - one.since > FRESH:
                one = self.open[key] = _List(iter(self.begin(key)), now)
            one.used = now
            for k in sorted(self.open, key=lambda k: self.open[k].used)[:-MOST]:
                del self.open[k]
            return one

    def page(self, key, start, n):
        """`n` of them, from number `start`. Raises what `begin` raises; the next time it is asked anew."""
        one = self._list(key, not start)
        try:
            return one.page(start, n)
        except BaseException:
            with self.lock:
                if self.open.get(key) is one:
                    del self.open[key]
            raise
