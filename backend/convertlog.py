"""The last lines of the log about converting, for an admin who looks on. The words are those of the log itself."""
import logging
import re
import threading
from collections import deque
from datetime import datetime

from filmstream import ADDED

KEPT = 60
NEAR = 12  # a remark that is among so many of the last lines already is only counted
ABOUT = ('conversions', 'filmstream')

_lines, _lock, _count = deque(maxlen=KEPT), threading.Lock(), 0


class _Keep(logging.Handler):
    def emit(self, record):
        global _count
        if record.module not in ABOUT or record.levelno == logging.WARNING and ADDED.search(record.getMessage()) and 'mmco' not in record.getMessage():
            return
        text = re.sub(r' @ 0x[0-9a-f]+', '', record.getMessage())
        with _lock:
            if record.levelno == logging.WARNING and (there := next((line for line in list(_lines)[-NEAR:] if line['text'] == text), None)):
                there['times'] += 1
                return
            _count += 1
            _lines.append({'i': _count, 'at': datetime.now().strftime('%H:%M:%S'), 'text': text, 'bad': record.levelno >= logging.ERROR, 'times': 1})


logging.getLogger('app').addHandler(_Keep())


def lines():
    with _lock:
        return [dict(line) for line in _lines]


def forget():
    with _lock:
        _lines.clear()
