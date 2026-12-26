"""Small films for the tests, made by ffmpeg when they are first asked for."""
import atexit
import shutil
import subprocess
import tempfile
from pathlib import Path

HOME = Path(tempfile.mkdtemp(prefix='untube-clips-'))
atexit.register(shutil.rmtree, HOME, ignore_errors=True)
PICTURE, SOUND = 'testsrc2=s=320x180:r=24000/1001', 'sine=r=48000:b=4'
HDR = 'colorprim=bt2020:transfer=smpte2084:colormatrix=bt2020nc:hdr10=1:max-cll=1000,400:master-display=G(13250,34500)B(7500,3000)R(34000,16000)WP(15635,16450)L(10000000,1)'
NL = '1\n00:00:01,000 --> 00:00:03,500\nEr is nog iemand aan boord.\n\n2\n00:00:05,000 --> 00:00:06,000\n<i>Wie?</i>\n'


def ffmpeg(*args):
    subprocess.run(['ffmpeg', '-hide_banner', '-v', 'error', '-y', *map(str, args)], check=True, capture_output=True)


def clip(name, seconds=30, *how, picture=PICTURE, more=()):
    """The clip with this name; the same name is made once."""
    path = HOME / name
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        ffmpeg('-f', 'lavfi', '-i', picture, '-f', 'lavfi', '-i', SOUND, *more, '-t', seconds, *how, path)
    return path


def plain(seconds=30):
    """As most films are: H.264 with B-frames in an mkv, keyframes on uneven places, sound in AC3 5.1."""
    return clip(f'plain-{seconds}.mkv', seconds, '-c:v', 'libx264', '-preset', 'ultrafast', '-x264-params', '8x8dct=1', '-bf', 3, '-force_key_frames', '0,2.1,4.7,9.9,11,18.3,26', '-g', 900, '-pix_fmt', 'yuv420p', '-c:a', 'ac3', '-ac', 6)


def ten():
    """HEVC in 10 bit with HDR."""
    return clip('ten.mkv', 12, '-c:v', 'libx265', '-preset', 'ultrafast', '-x265-params', f'log-level=none:keyint=100:{HDR}', '-pix_fmt', 'yuv420p10le', '-color_primaries', 'bt2020', '-color_trc', 'smpte2084', '-colorspace', 'bt2020nc', '-c:a', 'eac3')


def dim():
    """HDR as dark as a room in the evening: ten nits."""
    return clip('dim.mkv', 8, '-c:v', 'libx265', '-preset', 'ultrafast', '-x265-params', f'log-level=none:keyint=100:{HDR}', '-pix_fmt', 'yuv420p10le', '-color_primaries', 'bt2020', '-color_trc', 'smpte2084', '-colorspace', 'bt2020nc', '-c:a', 'aac', '-ac', 2,
                picture='color=black:s=320x180:r=24000/1001,format=yuv420p10le,lutyuv=y=328:u=512:v=512')


def rich():
    """Two sounds, two subtitles and two chapters."""
    (HOME / 'in.srt').write_text(NL)
    (HOME / 'in.txt').write_text(';FFMETADATA1\n[CHAPTER]\nTIMEBASE=1/1000\nSTART=0\nEND=5000\ntitle=Cast off\n[CHAPTER]\nTIMEBASE=1/1000\nSTART=5000\nEND=12000\n')
    return clip('rich.mkv', 12, '-map', '0:v', '-map', '1:a', '-map', '1:a', '-map', '2:s', '-map', '2:s', '-map_chapters', 3, '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a:0', 'aac', '-ac:a:0', 2, '-c:a:1', 'dca', '-ac:a:1', 6, '-strict', '-2', '-c:s', 'srt',
                '-metadata:s:a:0', 'language=dut', '-metadata:s:a:1', 'language=eng', '-metadata:s:a:1', 'title=The captain speaks', '-metadata:s:s:0', 'language=dut', '-metadata:s:s:1', 'language=eng', '-disposition:s:1', 'forced', more=('-i', HOME / 'in.srt', '-i', HOME / 'in.txt'))


def old():
    """An avi from long ago."""
    return clip('old.avi', 8, '-c:v', 'mpeg4', '-vtag', 'xvid', '-c:a', 'libmp3lame')


def simple():
    """What every browser plays."""
    return clip('simple.mp4', 8, '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ac', 2, '-movflags', '+faststart')


def light(path):
    """How bright the first picture is: 16 is black, 235 white."""
    said = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-frames:v', '1', '-vf', 'signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-', '-f', 'null', '-'], capture_output=True, text=True, check=True).stdout
    return float(said.rsplit('=', 1)[1])


def frames(path):
    return int(subprocess.run(['ffprobe', '-v', 'error', '-count_packets', '-select_streams', 'v', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', str(path)], capture_output=True, text=True, check=True).stdout.strip().strip(','))


def begins(path):
    """When the picture and the sound begin."""
    said = [subprocess.run(['ffprobe', '-v', 'error', '-select_streams', f'{kind}:0', '-show_entries', 'packet=pts_time', '-of', 'csv=p=0', str(path)], capture_output=True, text=True, check=True).stdout.split() for kind in 'va']
    return [min(float(t.strip(',')) for t in times) for times in said]


def stamp(t):
    """A moment as an .srt writes it."""
    ms = round(t * 1000)
    return f'{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}'


def shuffled():
    """H.264 whose pictures have their times in the order in which they are stored, not in which they are shown."""
    path = HOME / 'shuffled.mkv'
    if not path.exists():
        ffmpeg('-i', plain(), '-map', '0:v', '-map', '0:a', '-c', 'copy', '-bsf:v', "setts=pts='DTS'", path)
    return path


def photo():
    path = HOME / 'photo.jpg'
    if not path.exists():
        ffmpeg('-f', 'lavfi', '-i', 'testsrc2=s=1000x1500', '-frames:v', '1', path)
    return path
