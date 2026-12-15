"""離線測試正式網域與 GitHub Pages 專案路徑：python3 -m unittest discover -s tests"""
from pathlib import Path
import re
import subprocess
import tempfile
import unittest
from unittest.mock import patch
from urllib.parse import urljoin, urlsplit

import build
import seo


class NavigationTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.out = Path(tmp.name) / "site"

    def check_site(self, site):
        stocks = {c: {"name": n, "industry": "", "market": "twse"} for c, n in seo.KNOWN.items()}
        with patch.object(seo, "load_stocks", return_value=stocks), \
                patch("sys.argv", ["build.py", "--site-url", site, "--out", str(self.out)]):
            build.main()
        root = urlsplit(site).path
        for route in ("", "2330/", "2412/", "ride/2020-covid-crash/"):
            page = (self.out / route / "index.html").read_text(encoding="utf-8")
            self.assertIn(f'rel="canonical" href="{site}{route}"', page)
            self.assertIn(f'src="{root}app.js?v=', page)
            self.assertIn(f'href="{root}about/"', page)
            for link in re.findall(r'<a [^>]*href="([^"]+)"', page):
                if link.startswith("https://"):
                    continue
                # 選股使目前網址變成 /0050/，原本頁面上的導覽仍須指向同一目的地。
                self.assertEqual(urljoin(site + route, link), urljoin(site + "0050/", link))
                self.assertTrue(link.startswith(root), link)
                dest = urlsplit(link).path[len(root):]
                self.assertTrue((self.out / dest / "index.html").is_file(), link)
        home = (self.out / "index.html").read_text(encoding="utf-8")
        stock = (self.out / "2330/index.html").read_text(encoding="utf-8")
        self.assertIn(f'href="{root}2330/?range=5y"', stock)
        sitemap = (self.out / "sitemap.xml").read_text(encoding="utf-8")
        for route in ("2412/", "2357/", "3008/", "about/", "ride/2020-covid-crash/"):
            self.assertIn(f'href="{root}{route}"', home)
            self.assertIn(f'href="{root}{route}"', stock)
            alias = (self.out / "2330" / route / "index.html").read_text(encoding="utf-8")
            self.assertIn(f'rel="canonical" href="{site}{route}"', alias)
            self.assertIn(f'content="0;url={root}{route}"', alias)
            self.assertNotIn(site + "2330/" + route, sitemap)
        subprocess.run(["node", Path(__file__).with_name("navigation.cjs"), self.out, site], check=True)

    def test_custom_domain(self):
        self.check_site("https://stockcoaster.sectools.tw/")

    def test_project_site(self):
        self.check_site("https://example.github.io/StockCoaster/")
