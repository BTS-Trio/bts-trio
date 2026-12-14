"""PostgreSQL transport for the existing research store SQL contract.

Only the dedicated bts_review schema is used. Apply migration 004 explicitly;
an unavailable database never falls back to an ephemeral hosted SQLite file.
"""
from contextlib import contextmanager
from . import database


class Row(dict):
    def __getitem__(self, key):
        return list(self.values())[key] if isinstance(key, int) else super().__getitem__(key)


class Cursor:
    def __init__(self, cursor):
        self.cursor = cursor

    def fetchone(self):
        row = self.cursor.fetchone()
        return Row(row) if row is not None else None

    def fetchall(self):
        return [Row(row) for row in self.cursor.fetchall()]

    def __iter__(self):
        return iter(self.fetchall())


class Connection:
    def __init__(self, connection):
        self.connection = connection

    def execute(self, sql, params=()):
        # Statements are internal literals, never supplied by API callers.
        sql = sql.replace('?', '%s').replace('ORDER BY rowid DESC', 'ORDER BY seq DESC')
        if sql.startswith('INSERT OR REPLACE INTO candidates VALUES'):
            sql = sql.replace('INSERT OR REPLACE', 'INSERT')
            sql += ' ON CONFLICT(id) DO UPDATE SET body=excluded.body'
        return Cursor(self.connection.execute(sql, params))


@contextmanager
def connect():
    from psycopg.rows import dict_row
    with database.connect() as connection:
        connection.row_factory = dict_row
        connection.execute("SET LOCAL search_path TO bts_review, pg_catalog")
        connection.execute("SET LOCAL lock_timeout = '5s'")
        connection.execute("SET LOCAL statement_timeout = '15s'")
        # Serialize this small shared review workspace, including nested reads,
        # so a source cannot change between export checks and the audit event.
        connection.execute('SELECT pg_advisory_xact_lock(734982104)')
        row = connection.execute('SELECT version FROM schema_version WHERE id=1').fetchone()
        if not row or row['version'] != 1:
            raise RuntimeError('research_schema_not_ready')
        yield Connection(connection)
