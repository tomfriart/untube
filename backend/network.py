"""Whether who asks is at home or on the way. An iPhone or iPad tells no page whether it is on Wi-Fi, so there the address has to say it."""
import hashlib
from ipaddress import IPv6Address, ip_address, ip_network

import people
import schema

MOST = 12  # networks somebody calls Wi-Fi


def _read(text):
    text = text.strip()
    if text.startswith('['):
        text = text[1:].partition(']')[0]
    elif text.count(':') == 1:
        text = text.partition(':')[0]
    try:
        address = ip_address(text)
    except ValueError:
        return None
    return isinstance(address, IPv6Address) and address.ipv4_mapped or address


def whose(forwarded, direct):
    """The address of who asks. Every proxy adds the one it saw, so theirs is the first; `direct` is the last. Anybody can
    send another: good enough to choose the size of a picture, and for nothing else."""
    return _read((forwarded or '').partition(',')[0]) or _read(direct or '')


def _mark(person, address):
    """What is kept of a network. In a house every device has an IPv6 address of its own, with the same beginning."""
    return hashlib.sha256(f'{person} {ip_network((address, 32 if address.version == 4 else 64), strict=False)}'.encode()).hexdigest()[:16]


def of(conn, person, address):
    """home: on the network of the server. known: this person calls it Wi-Fi. away: any other, such as mobile data."""
    if address is None or address.is_private:
        return 'home'
    return 'known' if _mark(person, address) in people.settings(conn, person)['wifi_networks'] else 'away'


def call(conn, person, address, wifi):
    """Somebody says that this network is Wi-Fi, or that it is not."""
    mark = _mark(person, address)
    with schema.step(conn):
        s = people.settings(conn, person)
        others = [m for m in s['wifi_networks'] if m != mark]
        people.save_settings(conn, person, {**s, 'wifi_networks': [mark, *others][:MOST] if wifi else others}, server=False)
