"""Check compare_bench.lyr against the SQLite C API, then report timings.

Build both programs first as described in README.md. Process startup, database
setup, the first batch and the untimed state checks do not enter the medians.
"""
from collections import defaultdict
import csv
from statistics import median, quantiles
import subprocess
import sys
import unittest


def run(binary):
    output = subprocess.check_output([".work/" + binary], text=True)
    return output.splitlines()


class NativeComparison(unittest.TestCase):
    def compare(self, lyren, sqlite):
        self.assertEqual(lyren[-1], "value ok ()")
        self.assertEqual(len(lyren), len(sqlite) + 1)
        samples = defaultdict(list)
        checks = set()
        for a, b in zip(lyren[:-1], sqlite):
            # Rows, cold rows, preparation, workload, operations, digest, ns.
            left, right = a.split(), b.split()
            self.assertEqual(left[:-1], right[:-1], f"{a} vs {b}")
            rows, cold, mode, name, runs, _, ns = left
            key = rows, cold, mode, name
            count = int(runs)
            self.assertGreater(count, 0)
            times = int(ns), int(right[-1])
            if name in ("check", "final"):
                self.assertEqual(times, (0, 0))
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
        for pair in range(4):
            if pair % 2:
                sqlite, lyren = run("native_bench"), run("lyren_compare")
            else:
                lyren, sqlite = run("lyren_compare"), run("native_bench")
            for key, batches in self.compare(lyren, sqlite).items():
                samples[key].extend(batches)
        out = csv.writer(sys.stdout)
        out.writerow(["rows", "cold", "mode", "case", "lyren_us", "sqlite_us",
                      "lyren_over_sqlite", "lyren_p25", "lyren_p75",
                      "sqlite_p25", "sqlite_p75"])
        for key, batches in samples.items():
            self.assertEqual(len(batches), 36, key)
            lyren, sqlite = zip(*batches)
            a, b = median(lyren), median(sqlite)
            values = [a, b, a / b, *quartiles(lyren), *quartiles(sqlite)]
            out.writerow([*key, *(f"{v:.4f}" for v in values)])


def quartiles(times):
    low, _, high = quantiles(times, method="inclusive")
    return low, high


if __name__ == "__main__":
    unittest.main()
