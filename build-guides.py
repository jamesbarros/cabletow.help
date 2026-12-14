"""Generate full-size and imposed pocket PDFs from the website's referral data."""

import json
import re
import sys
from io import BytesIO
from pathlib import Path
from urllib.parse import urlsplit
from xml.etree import ElementTree
from xml.sax.saxutils import escape, quoteattr

from pypdf import PdfReader, PdfWriter
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfgen.canvas import Canvas
from reportlab.platypus import KeepTogether, PageBreak, Paragraph, SimpleDocTemplate


PAPER_WIDTH, PAPER_HEIGHT = letter
PANEL_WIDTH, PANEL_HEIGHT = PAPER_WIDTH / 2, PAPER_HEIGHT / 2
PANELS_PER_SIDE = 4
PANELS_PER_SHEET = 2 * PANELS_PER_SIDE
LOCAL_PANELS_PER_BOOKLET = 5
PANEL_POSITIONS = (
    (0, PANEL_HEIGHT),
    (PANEL_WIDTH, PANEL_HEIGHT),
    (0, 0),
    (PANEL_WIDTH, 0),
)

TEMPLATE_DIRECTORY = Path(__file__).with_name("print-templates")
NEED_LABELS = json.loads((Path(__file__).parent / "site" / "needs.json").read_text())
PLACEHOLDER = re.compile(r"{{\s*(\w+)\s*}}")
PARAGRAPH_STYLES = {"p": "body", "h1": "title", "h2": "section", "h3": "name"}


def load_templates():
    templates = {}
    for path in sorted(TEMPLATE_DIRECTORY.glob("*.html")):
        try:
            for block in ElementTree.parse(path).getroot():
                name = block.attrib["id"]
                if block.tag != "template" or name in templates:
                    raise ValueError(f"Expected a unique template block, got {name!r}")
                templates[name] = block
        except (ElementTree.ParseError, KeyError, ValueError) as error:
            raise ValueError(f"{path.name}: {error}") from error
    return templates


def fill_placeholders(text, values, transform=str):
    def replace(match):
        name = match[1]
        if name not in values:
            raise ValueError(f'Unknown print template field "{name}"')
        return transform(str(values[name]))

    return PLACEHOLDER.sub(replace, text or "")


def is_visible(element, values):
    required = element.get("data-if")
    excluded = element.get("data-unless")
    return (required is None or values[required]) and (
        excluded is None or not values[excluded]
    )


def paragraph_markup(element, values):
    """Translate the small set of inline HTML tags used by ReportLab."""
    parts = [fill_placeholders(element.text, values, escape)]
    for child in element:
        if is_visible(child, values):
            text = paragraph_markup(child, values)
            if child.tag == "a":
                href = fill_placeholders(child.attrib["href"], values)
                parts.append(f"<link href={quoteattr(href)}>{text}</link>")
            elif child.tag in ("b", "i"):
                parts.append(f"<{child.tag}>{text}</{child.tag}>")
            elif child.tag == "br":
                parts.append("<br />")
            elif child.tag == "span":
                parts.append(text)
            else:
                raise ValueError(f"Unsupported print template tag <{child.tag}>")
        parts.append(fill_placeholders(child.tail, values, escape))
    return "".join(parts)


def render_block(templates, name, values, styles):
    for element in templates[name]:
        if not is_visible(element, values):
            continue
        if include := element.get("data-include"):
            yield from render_block(templates, include, values, styles)
        else:
            style = element.get("class") or PARAGRAPH_STYLES[element.tag]
            yield Paragraph(paragraph_markup(element, values).strip(), styles[style])


def plain_block(templates, name, values):
    return [
        fill_placeholders("".join(element.itertext()).strip(), values)
        for element in templates[name]
    ]


def guide_styles(pocket):
    body_size = 11.5 if pocket else 12
    body = ParagraphStyle(
        "Body",
        fontSize=body_size,
        leading=body_size * 1.23,
        spaceAfter=4 if pocket else 3,
    )
    return {
        "body": body,
        "title": ParagraphStyle(
            "Title",
            parent=body,
            fontName="Helvetica-Bold",
            fontSize=25 if pocket else 32,
            leading=28 if pocket else 36,
            spaceBefore=6,
            spaceAfter=12,
            keepWithNext=True,
        ),
        "section": ParagraphStyle(
            "Section",
            parent=body,
            fontName="Helvetica-Bold",
            fontSize=15 if pocket else 18,
            leading=18 if pocket else 22,
            spaceBefore=10,
            spaceAfter=8,
            keepWithNext=True,
        ),
        "name": ParagraphStyle(
            "Referral name",
            parent=body,
            fontName="Helvetica-Bold",
            fontSize=body_size + 1,
            leading=body_size * 1.36,
            spaceBefore=7,
            spaceAfter=3,
            keepWithNext=True,
        ),
        "details": ParagraphStyle(
            "Referral details",
            parent=body,
            fontSize=body_size - 1,
            leading=body_size * 1.15,
            textColor=colors.HexColor("#353535"),
        ),
    }


def referral_card(templates, item, fallback_url, styles, pocket):
    source = item["sourceUrl"] or fallback_url
    values = {
        **item,
        "pocket": pocket,
        "need_label": (
            NEED_LABELS["Outreach"] if item.get("coordinator") else
            next((NEED_LABELS[category] for category in NEED_LABELS if category in item["categories"]), item["categories"][0])
        ),
        "categories": " · ".join(item["categories"]),
        "source_url": source,
        "source_label": (
            urlsplit(source).netloc
            if pocket
            else source.removeprefix("https://").removeprefix("http://")
        ),
        # On pocket panels, use the space for the phone number when one is available.
        "show_source": not pocket or not item["phone"],
        "human_review": bool(item.get("lastHumanReviewDate") and item.get("reviewedBy")),
        "hours": item.get("hours", ""),
        "eligibility": item.get("eligibility", ""),
    }
    return KeepTogether(list(render_block(templates, "referral", values, styles)))


def guide_story(templates, region, shared_referrals, values):
    pocket = values["pocket"]
    styles = guide_styles(pocket)
    story = list(render_block(templates, "header", values, styles))

    local = region["items"]
    if not pocket:
        for guide in region.get("guides", []):
            story.extend(render_block(templates, "local-guide", guide, styles))
    local = sorted(local, key=lambda item: not item.get("coordinator", False))
    if pocket:
        local = [item for item in local if item.get("pocket", True)]
    sections = [("local-referrals", local), ("shared-referrals", shared_referrals)]
    if pocket:
        # Reserve the cover, shared contacts panel, and back cover.
        # Divide local listings evenly across the remaining panels, rounding up.
        sections = []
        next_item = 0
        local_panels = min(len(local), LOCAL_PANELS_PER_BOOKLET)
        for panels_left in range(local_panels, 0, -1):
            count = (len(local) - next_item + panels_left - 1) // panels_left
            sections.append(("local-referrals", local[next_item : next_item + count]))
            next_item += count
        sections.append(("shared-referrals", shared_referrals))

    for block, items in sections:
        if not items:
            continue
        if pocket:
            story.append(PageBreak())
        story.extend(render_block(templates, block, values, styles))
        story.extend(
            referral_card(templates, item, region["referral"], styles, pocket)
            for item in items
        )

    if pocket:
        story.append(PageBreak())
    story.extend(render_block(templates, "helping", values, styles))
    return story


def render_guide(target, templates, region, shared_referrals, reviewed, identity, pocket=False):
    paper = (PANEL_WIDTH, PANEL_HEIGHT) if pocket else letter
    margin = 20 if pocket else 36
    region_url = f'cabletow.help/{region["slug"]}/index.html'
    values = {
        **identity,
        "region_name": region["name"],
        "state": region["state"],
        "region_url": f"https://{region_url}",
        "region_url_label": region_url,
        "reviewed": reviewed,
        "pocket": pocket,
        "format_name": "pocket" if pocket else "full-size",
    }
    title, author = plain_block(templates, "pdf-metadata", values)
    document = SimpleDocTemplate(
        target,
        pagesize=paper,
        title=title,
        author=author,
        leftMargin=margin,
        rightMargin=margin,
        topMargin=margin,
        bottomMargin=margin + 8,
    )

    def page_footer(canvas, page):
        left, right = plain_block(templates, "page-footer", {**values, "page_number": page.page})
        canvas.setFont("Helvetica", 8 if pocket else 9)
        canvas.setFillColor(colors.HexColor("#353535"))
        canvas.drawString(margin + 6, margin - 5, left)
        canvas.drawRightString(paper[0] - margin - 6, margin - 5, right)

    story = guide_story(templates, region, shared_referrals, values)
    document.build(story, page_footer, page_footer)


def add_cut_and_fold_marks(page):
    marks = BytesIO()
    canvas = Canvas(marks, pagesize=letter)
    canvas.setStrokeColor(colors.HexColor("#777777"))
    canvas.setLineWidth(0.5)
    canvas.setDash(4, 4)
    canvas.line(18, PANEL_HEIGHT, PAPER_WIDTH - 18, PANEL_HEIGHT)
    canvas.setDash()
    for y in (18, PANEL_HEIGHT - 12, PANEL_HEIGHT, PAPER_HEIGHT - 27):
        canvas.line(PANEL_WIDTH, y, PANEL_WIDTH, y + 9)
    canvas.save()
    page.merge_page(PdfReader(marks).pages[0])


def impose_booklet(logical_pdf, target):
    """Put two folded strips on each sheet, with duplex long-edge page order."""
    reader = PdfReader(logical_pdf)
    pages = reader.pages
    # Round up to whole sheets so unused panels can be left blank.
    sheet_count = (len(pages) + PANELS_PER_SHEET - 1) // PANELS_PER_SHEET
    panel_count = sheet_count * PANELS_PER_SHEET
    writer = PdfWriter()
    writer.add_metadata({
        "/Title": reader.metadata.title,
        "/Author": reader.metadata.author,
    })

    for offset in range(0, panel_count // 2, PANELS_PER_SIDE):
        first = 1 + offset
        last = panel_count - offset
        # A single sheet's front reads 8, 1 / 6, 3 and its back reads 2, 7 / 4, 5.
        # Each pair is one strip, read from left to right before folding.
        front = (last, first, last - 2, first + 2)
        back = (first + 1, last - 1, first + 3, last - 3)
        for side in (front, back):
            sheet = writer.add_blank_page(PAPER_WIDTH, PAPER_HEIGHT)
            for number, (x, y) in zip(side, PANEL_POSITIONS):
                if number <= len(pages):
                    sheet.merge_translated_page(pages[number - 1], x, y)
            add_cut_and_fold_marks(sheet)

    with target.open("wb") as output:
        writer.write(output)


def main():
    output = Path(sys.argv[1])
    data = json.load(sys.stdin.buffer)
    templates = load_templates()
    identity = data["identity"]
    shared = data["sharedReferrals"]
    reviewed = data["reviewed"]
    for region in data["regions"]:
        folder = output / region["slug"]
        render_guide(str(folder / "guide.pdf"), templates, region, shared, reviewed, identity)

        logical_pdf = BytesIO()
        render_guide(logical_pdf, templates, region, shared, reviewed, identity, pocket=True)
        impose_booklet(logical_pdf, folder / "pocket-guide.pdf")


if __name__ == "__main__":
    main()
