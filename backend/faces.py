"""The photos people choose for themselves: one square JPEG each, in a folder of the data. The drawings of children lie there too."""
import os
import re
import subprocess

SIZE, MOST = 256, 10 * 1024 * 1024
PIXELS = 100_000_000  # more is no photo, but something that takes all memory to open
# How a file starts, and what reads it. ffmpeg does not get to guess: some kinds of file can open others.
KINDS = ((rb'\xff\xd8\xff', 'jpeg_pipe'), (rb'\x89PNG\r\n\x1a\n', 'png_pipe'), (rb'GIF8[79]a', 'gif'), (rb'RIFF....WEBP', 'webp_pipe'))


def _path(folder, person):
    return folder / 'faces' / f'{person}.jpg'


def find(folder, person):
    path = _path(folder, person)
    return path if path.is_file() else None


def keep(folder, person, data, wide=SIZE, high=SIZE):
    """Makes someone's photo of a picture they sent: its middle. The one before is gone then. Returns its path."""
    kind = next((reader for start, reader in KINDS if re.match(start, data, re.DOTALL)), None)
    path = _path(folder, person)
    path.parent.mkdir(exist_ok=True)
    made = path.with_suffix('.tmp')
    try:
        if not kind or subprocess.run(
                ['nice', 'ffmpeg', '-hide_banner', '-loglevel', 'error', '-xerror', '-y', '-protocol_whitelist', 'pipe', '-max_pixels', str(PIXELS), '-err_detect', 'explode', '-f', kind, '-i', 'pipe:0',
                 '-frames:v', '1', '-vf', f'scale={wide}:{high}:force_original_aspect_ratio=increase,crop={wide}:{high}', '-pix_fmt', 'yuvj420p', '-q:v', '3', '-f', 'mjpeg', str(made)],
                input=data, capture_output=True, timeout=30).returncode or not made.stat().st_size:
            raise ValueError
        os.replace(made, path)
    except (OSError, ValueError, subprocess.SubprocessError):
        made.unlink(missing_ok=True)
        raise ValueError('UnTube cannot read this picture. Choose a JPEG, PNG, WebP or GIF.') from None
    return path


def drop(folder, person):
    _path(folder, person).unlink(missing_ok=True)
