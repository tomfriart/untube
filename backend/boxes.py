"""The boxes that an MP4 consists of."""


def box(data, at):
    """Kind, where its content begins and where it ends; None while not all of its head is there."""
    if at + 8 > len(data):
        return None
    size, kind, head = int.from_bytes(data[at:at + 4], 'big'), bytes(data[at + 4:at + 8]), 8
    if size == 1:
        if at + 16 > len(data):
            return None
        size, head = int.from_bytes(data[at + 8:at + 16], 'big'), 16
    if size < head or not kind.isalnum():
        raise ValueError('This is no MP4')
    return kind, at + head, at + size


def inside(data, a, z):
    while a < z and (one := box(data, a)):
        yield one
        a = one[2]


def find(data, a, z, *way):
    """Every box at the end of this way, such as moof, traf."""
    for kind, b, e in inside(data, a, z):
        if kind == way[0]:
            if len(way) == 1:
                yield b, e
            else:
                yield from find(data, b, e, *way[1:])


def number(data, at, n):
    return int.from_bytes(data[at:at + n], 'big')
