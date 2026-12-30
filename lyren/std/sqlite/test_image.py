"""Check the Lyren SQLite file writer with an independent SQLite reader."""
from contextlib import closing
from pathlib import Path
import sqlite3
import subprocess
import tempfile
import unittest


class SQLiteImage(unittest.TestCase):
    def test_export(self):
        binary = Path(__file__).resolve().parents[3] / ".work/sqlite_export"
        data = subprocess.check_output([binary], timeout=10)
        self.assertEqual(data[:16], b"SQLite format 3\0")
        self.assertEqual(len(data), 4 * 4096)
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "example.db"
            path.write_bytes(data)
            with closing(sqlite3.connect(path)) as db:
                self.assertEqual(db.execute("PRAGMA integrity_check").fetchall(),
                                 [("ok",)])
                self.assertEqual(db.execute("SELECT rowid,* FROM [more data]").fetchall(),
                                 [(-7, "it's here", 3)])
                # A hidden key must not occupy the next column in the record.
                db.execute("ALTER TABLE [more data] ADD COLUMN n INTEGER DEFAULT 42")
                self.assertEqual(db.execute("SELECT n FROM [more data]").fetchall(),
                                 [(42,)])
                db.execute("INSERT INTO [more data] DEFAULT VALUES")
                newest = db.execute("SELECT s,score FROM [more data] WHERE rowid=-6")
                self.assertEqual(newest.fetchone(), ("2.0", 3))
                with self.assertRaises(sqlite3.IntegrityError):
                    db.execute("UPDATE [more data] SET score=-1")
                low, high = -(2 ** 63), 2 ** 63 - 1
                rows = db.execute("SELECT * FROM t INDEXED BY ix_t_n ORDER BY n")
                self.assertEqual(rows.fetchall(), [
                    (128, -129, None, "two"),
                    (1, 0, None, "one"),
                    (high, 0, None, "last"),
                    (low, high, 1.25, "日本語😀\0x"),
                ])
                db.execute("INSERT INTO t(id) VALUES(9)")
                self.assertEqual(db.execute("SELECT n,r,title FROM t WHERE id=9").fetchone(),
                                 (-12, 1.25, "it's new"))
                with self.assertRaises(sqlite3.IntegrityError):
                    db.execute("INSERT INTO t VALUES(2,3,NULL,NULL)")


if __name__ == "__main__":
    unittest.main()
