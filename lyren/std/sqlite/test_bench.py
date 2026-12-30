"""Check the implementations against the SQLite C API, then report timings.

Build the programs first as described in README.md. Process startup, database
setup, the first batch and the untimed state checks do not enter the medians.
"""
import argparse
from collections import defaultdict
import csv
from statistics import median, quantiles
import subprocess
import sys
import unittest


PROGRAMS = {"lyren": "lyren_compare", "sqlite": "native_bench"}


def run(binary):
    cmd = [".work/" + binary]
    if binary == "lyren_fold":
        cmd = [".work/lyren_compare", "--fold"]
    if binary == "bsqlite_bench":
        cmd.append("--bsqlite")
    return subprocess.check_output(cmd, text=True).splitlines()


class NativeComparison(unittest.TestCase):
    def compare(self, streams):
        self.assertEqual(streams["lyren"][-1], "value ok ()")
        records = dict(streams, lyren=streams["lyren"][:-1])
        if "fold" in streams:
            self.assertEqual(streams["fold"][-1], "value ok ()")
            records["fold"] = streams["fold"][:-1]
        reference = records["sqlite"]
        for engine, lines in records.items():
            self.assertEqual(len(lines), len(reference), engine)
        samples = defaultdict(list)
        checks = set()
        for i, line in enumerate(reference):
            # Rows, cold rows, preparation, workload, operations, digest, ns.
            expected = line.split()
            rows, cold, mode, name, runs, _, _ = expected
            key = rows, cold, mode, name
            count = int(runs)
            self.assertGreater(count, 0)
            times = []
            for engine in PROGRAMS:
                fields = records[engine][i].split()
                self.assertEqual(fields[:-1], expected[:-1], f"{engine}, line {i + 1}")
                times.append(int(fields[-1]))
            if name in ("check", "final"):
                self.assertEqual(times, [0] * len(PROGRAMS))
                self.assertNotIn(key, checks)
                checks.add(key)
                continue
            self.assertGreater(min(times), 0, key)
            samples[key].append(tuple(t / count / 1000 for t in times))

        # Three table sizes with 12 cases in each mode and fresh DDL,
        # then point and update with a second, untouched table.
        self.assertEqual(len(samples), 3 * (12 * 2 + 1) + 2 * 2)
        self.assertEqual(len(checks), 3 * 2 * 2 + 2)
        for key, batches in samples.items():
            self.assertEqual(len(batches), 10, key)
        return {key: batches[1:] for key, batches in samples.items()}

    def test_paired_runs(self):
        samples = defaultdict(list)
        order = list(PROGRAMS)
        for _ in range(4):
            streams = {name: run(PROGRAMS[name]) for name in order}
            for key, batches in self.compare(streams).items():
                samples[key].extend(batches)
            order = order[1:] + order[:1]

        # Preserve the original columns for two-engine CSV consumers.
        out = csv.writer(sys.stdout)
        columns = ["rows", "cold", "mode", "case", "lyren_us", "sqlite_us",
                   "lyren_over_sqlite", "lyren_p25", "lyren_p75",
                   "sqlite_p25", "sqlite_p75"]
        for engine in list(PROGRAMS)[2:]:
            columns.extend([f"{engine}_us", f"{engine}_over_sqlite",
                            f"{engine}_p25", f"{engine}_p75", f"lyren_over_{engine}"])
        out.writerow(columns)
        for key, batches in samples.items():
            self.assertEqual(len(batches), 36, key)
            lyren, sqlite, *others = zip(*batches)
            a, b = median(lyren), median(sqlite)
            values = [a, b, a / b, *quartiles(lyren), *quartiles(sqlite)]
            for times in others:
                c = median(times)
                values.extend([c, c / b, *quartiles(times), a / c])
            out.writerow([*key, *(f"{v:.4f}" for v in values)])


def quartiles(times):
    low, _, high = quantiles(times, method="inclusive")
    return low, high


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("--blood", action="store_true", help="add blood_libs/sqlite")
    parser.add_argument("--bsqlite", action="store_true", help="add Blood's bsqlite")
    parser.add_argument("--fold", action="store_true", help="also stream Lyren rows")
    args, rest = parser.parse_known_args()
    if args.blood:
        PROGRAMS["blood"] = "blood_bench"
    if args.bsqlite:
        PROGRAMS["bsqlite"] = "bsqlite_bench"
    if args.fold:
        PROGRAMS["fold"] = "lyren_fold"
    unittest.main(argv=[sys.argv[0], *rest])
