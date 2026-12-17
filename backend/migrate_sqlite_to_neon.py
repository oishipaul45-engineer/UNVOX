import os
import sqlite3
from pathlib import Path
from dotenv import load_dotenv
from backend.postgres_compat import connect

load_dotenv(dotenv_path=Path(".env"), override=False)

url = os.getenv("DATABASE_URL")
if not url:
    raise SystemExit("DATABASE_URL is missing.")

source_path = Path("backend/sentra.sqlite3")
if not source_path.is_file():
    raise SystemExit("Original SQLite database not found.")

tables = [
    "users", "incidents", "causezero_reports",
    "unvox_access_dna", "unvox_ace_barriers",
    "unvox_dna_keys", "unvox_sos_attempts",
    "unvox_sos_receipts",
]

ddl = [
"""CREATE TABLE users (
 id BIGSERIAL PRIMARY KEY,
 username TEXT UNIQUE NOT NULL,
 password_hash TEXT NOT NULL,
 session_token_hash TEXT UNIQUE
)""",
"""CREATE TABLE incidents (
 id BIGSERIAL PRIMARY KEY,
 user_id BIGINT NOT NULL REFERENCES users(id),
 category TEXT NOT NULL,
 location TEXT NOT NULL,
 description TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP::text)
)""",
"""CREATE TABLE causezero_reports (
 user_id BIGINT NOT NULL,
 lat_cell INTEGER NOT NULL,
 lon_cell INTEGER NOT NULL,
 category TEXT NOT NULL,
 PRIMARY KEY (user_id, lat_cell, lon_cell, category)
)""",
"""CREATE TABLE unvox_access_dna (
 user_id BIGINT PRIMARY KEY,
 profile TEXT NOT NULL
)""",
"""CREATE TABLE unvox_ace_barriers (
 user_id BIGINT NOT NULL,
 category TEXT NOT NULL,
 count INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY (user_id, category)
)""",
"""CREATE TABLE unvox_dna_keys (
 user_id BIGINT PRIMARY KEY,
 external_id TEXT UNIQUE NOT NULL
)""",
"""CREATE TABLE unvox_sos_attempts (
 id BIGSERIAL PRIMARY KEY,
 user_id BIGINT NOT NULL,
 attempted_at DOUBLE PRECISION NOT NULL
)""",
"""CREATE TABLE unvox_sos_receipts (
 sid TEXT PRIMARY KEY,
 user_id BIGINT NOT NULL,
 created_at DOUBLE PRECISION NOT NULL
)""",
"CREATE INDEX unvox_incidents_user_patterns ON incidents(user_id, category, location)",
"CREATE INDEX unvox_incidents_user_recent ON incidents(user_id, id DESC)",
"CREATE INDEX unvox_sos_attempts_user_time ON unvox_sos_attempts(user_id, attempted_at)",
"CREATE INDEX unvox_sos_receipts_user ON unvox_sos_receipts(user_id, sid)",
]

src = sqlite3.connect(source_path)
src.row_factory = sqlite3.Row
pg = None

try:
    source_data = {}
    primary_keys = {}

    for table in tables:
        info = src.execute(f'PRAGMA table_info("{table}")').fetchall()
        if not info:
            raise RuntimeError(f"Source table missing: {table}")

        columns = [r["name"] for r in info]
        pk = [r["name"] for r in sorted(info, key=lambda x: x["pk"]) if r["pk"]]
        if not pk:
            raise RuntimeError(f"No primary key found for {table}")

        primary_keys[table] = pk
        source_data[table] = [
            tuple(row[c] for c in columns)
            for row in src.execute(f'SELECT * FROM "{table}"').fetchall()
        ]

    pg = connect(url)

    existing = {
        row[0] for row in pg.execute("""
            SELECT table_name
            FROM information_schema.tables
            WHERE table_schema = 'public'
              AND table_type = 'BASE TABLE'
        """).fetchall()
    }

    conflicts = sorted(set(tables) & existing)
    if conflicts:
        raise RuntimeError(
            "Migration refused: target tables already exist: "
            + ", ".join(conflicts)
        )

    print("Creating PostgreSQL schema...")
    for statement in ddl:
        pg.execute(statement)

    print("Copying SQLite records...")
    for table in tables:
        info = src.execute(f'PRAGMA table_info("{table}")').fetchall()
        columns = [r["name"] for r in info]
        placeholders = ",".join(["?"] * len(columns))
        col_sql = ",".join(f'"{c}"' for c in columns)
        insert_sql = (
            f'INSERT INTO "{table}" ({col_sql}) VALUES ({placeholders})'
        )

        for record in source_data[table]:
            pg.execute(insert_sql, record)

        print(f"  {table}: {len(source_data[table])} rows copied")

    print("Verifying every row...")
    for table in tables:
        info = src.execute(f'PRAGMA table_info("{table}")').fetchall()
        columns = [r["name"] for r in info]
        order = ",".join(f'"{c}"' for c in primary_keys[table])

        source_rows = source_data[table]
        target_rows = [
            tuple(row[c] for c in columns)
            for row in pg.execute(
                f'SELECT * FROM "{table}" ORDER BY {order}'
            ).fetchall()
        ]

        source_sorted = sorted(
            source_rows,
            key=lambda row: tuple(
                row[columns.index(k)] for k in primary_keys[table]
            )
        )

        if source_sorted != target_rows:
            raise RuntimeError(f"DATA VERIFICATION FAILED: {table}")

        print(f"  {table}: VERIFIED ({len(target_rows)} rows)")

    print("Restoring generated-ID sequences...")
    for table in ("users", "incidents", "unvox_sos_attempts"):
        pg.execute(
            "SELECT setval(pg_get_serial_sequence(?, 'id'), "
            "COALESCE((SELECT MAX(id) FROM " + table + "), 1), "
            "(SELECT COUNT(*) > 0 FROM " + table + "))",
            (table,),
        )

    pg.commit()
    print("\nMIGRATION SUCCESSFUL")
    print("All 8 tables and their records were verified.")
    print("Original SQLite database was not modified.")

except Exception:
    if pg is not None:
        try:
            pg.raw.rollback()
        except Exception:
            pass
    raise
finally:
    src.close()
    if pg is not None:
        pg.close()
