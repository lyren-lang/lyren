"""SQLike cases for sqlite_host.execute. Build .work/sql_demo first.

The fixtures write the input bytes. Each query and change goes through the native
Lyren plan decoder. See README.md and LICENSE.sqlike.txt.
"""
from contextlib import closing
import os
import sqlite3
import struct
import timeit
import unittest

from sqlite_host import execute


# The wire format takes unsigned words and UTF-8 text. SQL is fixed ASCII.
def plan(sql, *args):
    mode = b"S" if sql.startswith("SELECT ") else b"D"
    data = bytearray(mode + sql.encode("ascii") + b"\0")
    for value in args:
        if isinstance(value, str):
            text = value.encode("utf-8")
            data.extend(struct.pack("<BI", 2, len(text)))
            data.extend(text)
        else:
            data.extend(struct.pack("<BI", 1, value))
    data.append(0)
    return bytes(data)


class SQLike(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)

    def test_preparation_and_statement_rollback(self):
        self.db.execute("CREATE TABLE _conformance_guard("
                        "id INTEGER PRIMARY KEY,n INTEGER)")
        execute(self.db, plan("INSERT INTO _conformance_guard VALUES(1,1),(2,2)"))
        state = plan("SELECT id,n FROM _conformance_guard ORDER BY id")
        for sql, error in preparation_cases:
            with self.subTest(sql=sql):
                with self.assertRaisesRegex(sqlite3.DatabaseError, error):
                    execute(self.db, plan(sql))
                # No host rollback here. The first changed row must also be restored.
                self.assertEqual(execute(self.db, state), [(1, 1), (2, 2)])

    def test_constraints_and_caller_rollback(self):
        self.db.execute("CREATE TABLE constraints_test(id INTEGER PRIMARY KEY,"
                        "v TEXT NOT NULL UNIQUE,n INTEGER CHECK(n>=0))")
        insert = "INSERT INTO constraints_test VALUES(?,?,?)"
        with self.db:
            self.assertEqual(execute(self.db, plan(insert, 1, "one", 0)), 1)
        with self.assertRaisesRegex(sqlite3.IntegrityError, "UNIQUE"):
            with self.db:
                change = plan("UPDATE constraints_test SET n=? WHERE id=?", 7, 1)
                self.assertEqual(execute(self.db, change), 1)
                execute(self.db, plan(insert, 2, "one", 1))
        rows = plan("SELECT * FROM constraints_test ORDER BY id")
        self.assertEqual(execute(self.db, rows), [(1, "one", 0)])

    def test_binary_order_and_embedded_zero(self):
        self.db.execute("CREATE TABLE words(v TEXT PRIMARY KEY NOT NULL)")
        insert = "INSERT INTO words VALUES(?),(?),(?),(?)"
        values = plan(insert, "😀", "\ue000", "a", "A")
        self.assertEqual(execute(self.db, values), 4)
        query = plan("SELECT v FROM words ORDER BY v COLLATE BINARY")
        ordered = [("A",), ("a",), ("\ue000",), ("😀",)]
        self.assertEqual(execute(self.db, query), ordered)
        text = "日本語😀\0"
        binding = plan("SELECT typeof(?),?,?+0,CAST(? AS TEXT)", text, text, text, text)
        self.assertEqual(execute(self.db, binding), [("text", text, 0, text)])


class SQLiteWorkload(unittest.TestCase):
    def test_queries(self):
        timed = os.environ.get("SQLIKE_BENCH") == "1"
        datasets = [(100, 0)]
        if timed:
            datasets.extend([(1000, 0), (5000, 0), (100, 5000)])
        for count, cold in datasets:
            with self.subTest(rows=count, cold=cold):
                with closing(sqlite3.connect(":memory:")) as db:
                    self.seed(db, "t", count)
                    db.execute("CREATE INDEX ix_t_n ON t(n)")
                    self.seed(db, "cold", cold)
                    db.commit()
                    self.compare_queries(db, count, cold, timed)

    def seed(self, db, table, count):
        # Each row i has key i+1 and n = 3*i. The batch size is 100.
        db.execute(f"CREATE TABLE {table}(id INTEGER PRIMARY KEY,n INTEGER,"
                   "grp INTEGER,title TEXT)")
        marks = ",".join(["(?,?,?,?)"] * 100)
        sql = f"INSERT INTO {table} VALUES" + marks
        for start in range(0, count, 100):
            rows = ((i + 1, 3 * i, i % 8, f"note{i}")
                    for i in range(start, start + 100))
            request = plan(sql, *(v for row in rows for v in row))
            self.assertEqual(execute(db, request), 100)

    def compare_queries(self, db, count, cold, timed):
        key = count // 2
        projection = [(i + 1, 3 * i, f"note{i}") for i in range(count)]
        point = "SELECT id,n,title FROM t WHERE id=?"
        span = "SELECT id,n,title FROM t WHERE n>=? AND n<? ORDER BY n"
        scan = "SELECT id,n,title FROM t ORDER BY id"
        # The plan takes unsigned numbers, so the minus sign belongs to the SQL.
        queries = [
            ("constant", plan("SELECT ?+1 AS n,upper(?) AS t", 2, "hello"),
             [(3, "HELLO")]),
            ("point", plan(point, key), [projection[key - 1]]),
            ("miss", plan(point, count + 1), []),
            ("range", plan(span, 3 * key, 3 * (key + 10)), projection[key:key + 10]),
            ("limit", plan(scan + " LIMIT 10"), projection[:10]),
            ("aggregate", plan("SELECT sum(n),count(*) FROM t"),
             [(3 * count * (count - 1) // 2, count)]),
            ("scan", plan(scan), projection),
            ("update", plan("UPDATE t SET n=-? WHERE id=?", 7, key), 1),
        ]
        for name, request, expected in queries:
            if cold and name not in ("point", "update"):
                continue
            with self.subTest(query=name):
                self.assertEqual(execute(db, request), expected)
                if timed:
                    runs = 5
                    times = timeit.repeat(lambda: execute(db, request),
                                          repeat=7, number=runs)
                    self.assertEqual(execute(db, request), expected)
                    ms = sorted(t * 1000 / runs for t in times)
                    print(f"{count:4} + {cold:4} cold  {name:9} "
                          f"{ms[0]:.3f} ms ({ms[3]:.3f} ms)  7 x {runs}")
        changed = [(key, -7, f"note{key - 1}")]
        self.assertEqual(execute(db, plan(point, key)), changed)


# tests/compatibility/preparation-cases.ts, in source order.
preparation_cases = [
    ("SELECT CASE WHEN 1 THEN 1 ELSE missing END FROM _conformance_guard WHERE 0",
     "no such column"),
    ("SELECT (SELECT 1,2)", "sub-select|subquery"),
    ("SELECT 1 IN(SELECT 1,2)", "sub-select|subquery"),
    ("SELECT EXISTS(SELECT missing FROM _conformance_guard WHERE 0)", "no such column"),
    ("SELECT CASE WHEN 1 THEN abs(-9223372036854775808) ELSE 0 END",
     "integer overflow"),
    ("UPDATE _conformance_guard SET n=CASE WHEN id=1 THEN 9 "
     "ELSE abs(-9223372036854775808) END", "integer overflow"),
    ("INSERT INTO _conformance_guard VALUES(3,3),(4,abs(-9223372036854775808))",
     "integer overflow"),
    ("UPDATE _conformance_guard SET n=(SELECT 1,2)", "sub-select|subquery"),
    ("DELETE FROM _conformance_guard WHERE CASE WHEN id=1 THEN 1 "
     "ELSE abs(-9223372036854775808) END", "integer overflow"),
    ("INSERT INTO _conformance_guard VALUES(3,3),(1,4)", "UNIQUE constraint failed"),
    ("SELECT n FROM _conformance_guard WHERE CASE WHEN 1 THEN sum(n) ELSE 0 END",
     "misuse of aggregate"),
]


if __name__ == "__main__":
    unittest.main()
