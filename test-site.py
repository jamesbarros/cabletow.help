"""Check generated help flows and PDFs without requiring a browser."""

import json
import unittest
from html.parser import HTMLParser
from pathlib import Path

from pypdf import PdfReader


ROOT = Path(__file__).parent
REGIONS = json.loads((ROOT / "regions/index.json").read_text())["regions"]


class Page(HTMLParser):
    def __init__(self, html):
        super().__init__(convert_charrefs=True)
        self.ids = []
        self.links = []
        self.labelled_by = []
        self.feed(html)

    def handle_starttag(self, tag, attributes):
        attributes = dict(attributes)
        if "id" in attributes:
            self.ids.append(attributes["id"])
        self.labelled_by.extend(attributes.get("aria-labelledby", "").split())
        if tag == "a":
            self.links.append(attributes.get("href", ""))


def section(html, category):
    start = html.index(f'<section class="need-section" aria-labelledby="{category}">')
    return html[start:html.index("</section>", start)]


class HelpFlowTests(unittest.TestCase):
    def test_navigation_targets_and_downloads_exist(self):
        for path in (ROOT / "dist").rglob("*.html"):
            with self.subTest(page=str(path)):
                html = path.read_text()
                page = Page(html)
                self.assertEqual(len(page.ids), len(set(page.ids)), "Duplicate IDs")
                for target in page.labelled_by:
                    self.assertIn(target, page.ids, "Missing accessible section label")
                for href in page.links:
                    if href.startswith("#"):
                        self.assertIn(href[1:], page.ids, "Broken section link")
                    elif ":" not in href:
                        filename, _, fragment = href.partition("#")
                        destination = (path.parent / filename).resolve()
                        self.assertTrue(destination.is_file(), f"Missing {href}")
                        if fragment:
                            self.assertIn(fragment, Page(destination.read_text()).ids)
                self.assertNotIn("{{", html, "Unrendered template field")
                self.assertNotIn("<script", html, "Core flow must not need JavaScript")

    def test_regional_actions_are_visible_and_print_instructions_follow_resources(self):
        for slug in REGIONS:
            with self.subTest(region=slug):
                html = (ROOT / "dist" / slug / "index.html").read_text()
                data = json.loads((ROOT / "regions" / f"{slug}.json").read_text())
                if data.get("guides"):
                    self.assertLess(html.index('aria-label="Locally maintained guides"'),
                                    html.index('class="start-panel"'))
                self.assertLess(html.index('class="start-panel"'), html.index('class="need-group"'))
                self.assertLess(html.rindex('class="need-section"'), html.index('class="print-guides"'))
                self.assertEqual(html.count('href="#outreach"'), 1 if 'id="outreach"' in html else 0)
                self.assertNotIn('<h3>Community referral line</h3>', html)
                self.assertIn('href="../index.html#choose-state"', html)
                for category in ["food", "medical", "hygiene", "crisis"]:
                    self.assertNotIn("No listing guarantees a bed", section(html, category))

    def test_recommendations_are_explicit_and_match_the_selected_need(self):
        for slug in REGIONS:
            data = json.loads((ROOT / "regions" / f"{slug}.json").read_text())
            html = (ROOT / "dist" / slug / "index.html").read_text()
            self.assertEqual(html.count('class="priority"'), len(data.get("startingPoints", {})))
        humboldt = (ROOT / "dist/humboldt/index.html").read_text()
        food = section(humboldt, "food")
        self.assertLess(food.index("Food for People"), food.index("Eureka Rescue Mission"))
        antelope = (ROOT / "dist/antelope-valley/index.html").read_text()
        crisis = section(antelope, "crisis")
        self.assertLess(crisis.index("Suicide &amp; Crisis Lifeline"), crisis.index("Sexual Assault"))

    def test_published_constraints_and_limited_coverage_are_not_hidden(self):
        antelope = (ROOT / "dist/antelope-valley/index.html").read_text()
        self.assertIn("We haven’t listed a direct local service", section(antelope, "medical"))
        self.assertIn("Published hours", section(antelope, "shelter"))
        phoenix = (ROOT / "dist/phoenix/index.html").read_text()
        self.assertIn("Who it serves", section(phoenix, "shelter"))
        self.assertIn("Families with children under 18", section(phoenix, "shelter"))
        hygiene = section((ROOT / "dist/humboldt/index.html").read_text(), "hygiene")
        self.assertIn("Confirm whether showers are available", hygiene)

    def test_published_constraints_are_preserved_in_both_print_formats(self):
        for slug in REGIONS:
            data = json.loads((ROOT / "regions" / f"{slug}.json").read_text())
            for filename in ["guide.pdf", "pocket-guide.pdf"]:
                with self.subTest(region=slug, guide=filename):
                    pdf = PdfReader(ROOT / "dist" / slug / filename)
                    self.assertGreater(len(pdf.pages), 0)
                    if filename == "pocket-guide.pdf":
                        self.assertEqual(len(pdf.pages) % 2, 0, "Booklet needs complete sheets")
                    text = " ".join(" ".join(page.extract_text() or "" for page in pdf.pages).split())
                    for item in data["items"]:
                        if filename == "pocket-guide.pdf" and not item.get("pocket", True):
                            continue
                        if item.get("hours"):
                            self.assertIn("Published hours:", text)
                            self.assertIn(item["hours"].split(",")[0], text)
                        if item.get("eligibility"):
                            self.assertIn("Who it serves:", text)
                            self.assertIn(item["eligibility"].split(".")[0], text)


if __name__ == "__main__":
    unittest.main()
