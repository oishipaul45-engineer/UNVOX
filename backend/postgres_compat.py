import re
import sqlite3
from urllib.parse import urlparse, unquote
import pg8000.dbapi


class HybridRow(dict):
    def __init__(self, names, values):
        super().__init__(zip(names, values))
        self._values = tuple(values)

    def __getitem__(self, key):
        if isinstance(key, int):
            return self._values[key]
        return super().__getitem__(key)


class Cursor:
    def __init__(self, cursor):
        self.cursor = cursor
        self.names = [c[0] for c in (cursor.description or [])]

    @property
    def rowcount(self):
        return self.cursor.rowcount

    def fetchone(self):
        row = self.cursor.fetchone()
        return HybridRow(self.names, row) if row is not None else None

    def fetchall(self):
        return [HybridRow(self.names, row) for row in self.cursor.fetchall()]


class Connection:
    def __init__(self, raw):
        self.raw = raw

    def execute(self, sql, params=()):
        sql = sql.strip()
        if sql.upper() == "BEGIN IMMEDIATE":
            return Cursor(self.raw.cursor())

        ignored = bool(re.match(r"INSERT\s+OR\s+IGNORE\s+INTO", sql, re.I))
        if ignored:
            sql = re.sub(r"INSERT\s+OR\s+IGNORE\s+INTO", "INSERT INTO", sql, flags=re.I)
            if "ON CONFLICT" not in sql.upper():
                sql += " ON CONFLICT DO NOTHING"

        sql = sql.replace("?", "%s")
        cur = self.raw.cursor()
        try:
            cur.execute(sql, tuple(params or ()))
        except Exception as exc:
            if type(exc).__name__ == "IntegrityError":
                raise sqlite3.IntegrityError(str(exc)) from None
            raise
        return Cursor(cur)

    def executescript(self, script):
        for statement in script.split(";"):
            if statement.strip():
                self.execute(statement)

    def commit(self):
        self.raw.commit()

    def close(self):
        self.raw.close()


def connect(database_url):
    parsed = urlparse(database_url)
    if parsed.scheme not in ("postgres", "postgresql"):
        raise ValueError("DATABASE_URL must be a PostgreSQL URL")
    raw = pg8000.dbapi.connect(
        user=unquote(parsed.username or ""),
        password=unquote(parsed.password or ""),
        host=parsed.hostname,
        port=parsed.port or 5432,
        database=parsed.path.lstrip("/"),
        ssl_context=True,
        timeout=10,
    )
    return Connection(raw)
