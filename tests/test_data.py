"""離線測試股價快照與還原權息：python3 -m unittest discover -s tests"""
import contextlib
import io
import json
from pathlib import Path
import subprocess
import tempfile
import time
import unittest
from unittest import mock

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

    def build(self, live, api):
        """跑一次 snapshots.build，網路全部換成假的。"""
        def fake(url, *_):
            r = live if url.startswith("https://site.test/") else api
            if isinstance(r, Exception):
                raise r
            return r
        with tempfile.TemporaryDirectory() as out, mock.patch.object(snapshots, "_json", fake), \
                mock.patch.object(snapshots, "codes", lambda: ["2330"]), \
                mock.patch.object(snapshots.time, "sleep"), contextlib.redirect_stderr(io.StringIO()) as err, \
                contextlib.redirect_stdout(io.StringIO()) as log:
            snaps = snapshots.build(out, "https://site.test/", {})
            index = json.loads((Path(out) / "data" / "index.json").read_text(encoding="utf-8"))
        return snaps, index["built"], log.getvalue(), err.getvalue()

    def test_build_reuses_and_falls_back(self):
        snap = {"code": "2330", "name": "台積電", "built": int(time.time()), "base": "2026-01-02", "last": "2026-01-02", "d": [0], "c": [1], "v": [1], "ev": []}
        down = OSError("402")
        self.assertIn("'reused': 1", self.build(snap, down)[2])  # 夠新：完全不問資料源
        old = {**snap, "built": 1_600_000_000}
        snaps, built, log, _ = self.build(old, down)  # 過期又抓不到：沿用舊的，日期照實保留
        self.assertIn("'stale': 1", log)
        self.assertEqual((snaps["2330"], built["2330"]), (old, 1_600_000_000))
        snaps, built, log, err = self.build(down, down)  # 兩邊都沒有：略過，而且要留下記錄
        self.assertEqual((snaps, built), ({}, {}))
        self.assertIn("live snapshot 2330", err)

    def test_stats(self):
        series = [["2025-01-02", 100.0], ["2025-06-02", 150.0], ["2025-09-01", 120.0], ["2026-01-02", 130.0]]
        self.assertAlmostEqual(snapshots.stats(series, 1)["ret"], 0.3)
        self.assertAlmostEqual(snapshots.stats(series, 1)["mdd"], -0.2)
        self.assertIsNone(snapshots.stats(series, 3))


if __name__ == "__main__":
    unittest.main()
