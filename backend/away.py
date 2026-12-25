"""Who is away to sign in with authentik, and how it went once they are back. Kept in memory, a few minutes, for one browser each."""
import secrets
import threading
from datetime import timedelta


class Trips:
    KEPT, MOST, EACH = timedelta(minutes=10), 2000, 5  # browsers, and tabs of one of them

    def __init__(self):
        self.seen, self.lock = {}, threading.Lock()

    def _of(self, token, now):
        one = self.seen.get(token)
        if one and now > one['until']:
            del self.seen[token]
            return None
        return one

    def _keep(self, token, now):
        """The place of this browser, a new one when it has none. Returns (token, place)."""
        one = self._of(token, now)
        if one is None:
            token, one = secrets.token_urlsafe(32), {'trips': {}, 'arrived': None}
        self.seen.pop(token, None)
        self.seen[token] = one  # the last one now
        one['until'] = now + self.KEPT
        while len(self.seen) > self.MOST:
            del self.seen[next(iter(self.seen))]
        return token, one

    def leave(self, token, trip, now):
        """Somebody goes. Returns what their cookie has to say."""
        with self.lock:
            token, one = self._keep(token, now)
            one['arrived'] = None
            one['trips'][trip['state']] = trip
            while len(one['trips']) > self.EACH:
                del one['trips'][next(iter(one['trips']))]
            return token

    def back(self, token, state, now):
        """What to remember of the trip somebody comes back from: once, and only in the same browser."""
        with self.lock:
            one = self._of(token, now)
            return one and one['trips'].pop(state, None)

    def arrive(self, token, arrived, now):
        """How it went. Returns what the cookie has to say, which is new when there was none."""
        with self.lock:
            token, one = self._keep(token, now)
            one['arrived'] = arrived
            return token

    def arrived(self, token, now):
        with self.lock:
            one = self._of(token, now)
            return one and one['arrived']

    def forget(self, token):
        with self.lock:
            self.seen.pop(token, None)

    def forget_all(self):
        with self.lock:
            self.seen.clear()
