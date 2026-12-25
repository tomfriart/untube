"""For the console of the container, when somebody can not get in any more:

    docker exec untube python console.py password          names the admins
    docker exec untube python console.py password Robin    gives Robin a new password and prints it

UnTube can go on running.
"""
import os
import sqlite3
import sys
from pathlib import Path

import access
import outside
import people
import schema
import signing


def as_the_server(db):
    """The console is root and the server often is not: it could not open what root makes here."""
    owner = db.stat()
    if os.geteuid() == 0 and (owner.st_uid or owner.st_gid):
        os.setgroups([])
        os.setgid(owner.st_gid)
        os.setuid(owner.st_uid)


def new_password(conn, name):
    person = people.by_name(conn, name) if name else None
    if person is None:
        admins = [r[0] for r in conn.execute("SELECT name FROM people WHERE role = 'admin' ORDER BY admin_since, id")]
        return f"{'Nobody has this name. ' if name else ''}Admins: {', '.join(admins)}\nFor a new password: python console.py password \"{admins[0]}\"", 1
    card = people.card(conn, person)
    if card['role'] == 'child':
        return 'A Kids profile has no password.', 1
    password = signing.made_up()
    signing.set_password(conn, person, password, signing.now())
    says = f"The new password of {card['name']} is {password}\nEvery device of {card['name']} has to sign in again."
    if not outside.password_counts(conn, person):  # it would open nothing
        outside.only_one(conn, None)
        says += '\nName and password work for everybody again.'
    return says, 0


def main(args):
    if not args or args[0] != 'password' or len(args) > 2:
        return __doc__.strip(), 2
    db = Path(os.environ.get('DATA_DIR', '/app/data')) / 'db.sqlite'
    if not db.exists():
        return 'There is no library here.', 1
    as_the_server(db)
    if schema.version(db) != schema.VERSION:
        return 'Start this version of UnTube once first.', 1
    conn = sqlite3.connect(str(db), timeout=30)
    conn.row_factory = sqlite3.Row
    conn.execute('PRAGMA foreign_keys=ON')
    try:
        if not access.on(conn):
            return 'Nobody signs in here, so there is no password.', 1
        return new_password(conn, args[1] if len(args) == 2 else '')
    finally:
        conn.close()


if __name__ == '__main__':
    says, code = main(sys.argv[1:])
    print(says)
    sys.exit(code)
