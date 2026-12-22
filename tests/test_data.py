"""離線測試股價快照與還原權息：python3 -m unittest discover -s tests"""
import json
from pathlib import Path
import subprocess
import tempfile
import unittest

import content
import seo
import snapshots


class DataTest(unittest.TestCase):
    def ride(self, slug):
        return json.loads((Path(seo.PUBLIC) / "data" / f"ride-{slug}.json").read_text(encoding="utf-8"))

    def test_every_ride_has_bundled_data(self):
        for r in content.RIDES:
            snap = self.ride(r["slug"])
            self.assertEqual(snap["code"], r["code"])
            self.assertGreaterEqual(snap["base"], r["start"])
            self.assertLessEqual(snap["last"], r["end"])
            self.assertEqual(len(snap["d"]), len(snap["c"]))

    def test_frontend_matches_python(self):
        exp = {r["slug"]: snapshots.adjusted(self.ride(r["slug"])) for r in content.RIDES}
        with tempfile.NamedTemporaryFile("w", suffix=".json") as f:
            json.dump({"expected": exp, "rides": json.loads(content.rides_json())}, f)
            f.flush()
            subprocess.run(["node", Path(__file__).with_name("data.mjs"), seo.PUBLIC, f.name], check=True)

    def test_event_detection(self):
        rows = [{"date": "2026-01-02", "close": 100.0, "spread": 1.0}, {"date": "2026-01-05", "close": 101.0, "spread": 1.0},
                {"date": "2026-01-06", "close": 95.0, "spread": 0.0}, {"date": "2026-01-07", "close": 24.0, "spread": 0.0}]
        self.assertEqual(snapshots.event_days(rows), {"2026-01-06", "2026-01-07"})
        self.assertFalse(snapshots.is_split(rows, "2026-01-06"))
        self.assertTrue(snapshots.is_split(rows, "2026-01-07"))

    def test_stats(self):
        series = [["2025-01-02", 100.0], ["2025-06-02", 150.0], ["2025-09-01", 120.0], ["2026-01-02", 130.0]]
        self.assertAlmostEqual(snapshots.stats(series, 1)["ret"], 0.3)
        self.assertAlmostEqual(snapshots.stats(series, 1)["mdd"], -0.2)
        self.assertIsNone(snapshots.stats(series, 3))


if __name__ == "__main__":
    unittest.main()
