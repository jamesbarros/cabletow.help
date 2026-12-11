"""Generate full-size and imposed pocket PDFs from the website's referral data."""

import json
import sys
from io import BytesIO
from pathlib import Path
from urllib.parse import urlsplit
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

CALL_FIRST = (
    "Call before traveling. Confirm eligibility, opening hours and availability. "
    "No listing guarantees a bed."
)
REVIEW_NOTE = "Confirm details and availability directly with the provider."
HELPING = (
    "Ask what the person needs today. With their permission, call the provider together. "
    "Confirm how to get there and what to bring. If someone is fleeing abuse, use a safe phone "
    "and keep their location private."
)
REFERRAL_CHECKLIST = (
    "Ask what the person needs today, including food, a safe place to sleep, or medical help.",
    "With permission, call together. Ask about eligibility, hours, availability and what to bring.",
    "Confirm the address and transportation before leaving. Ask about children, pets or accessibility when relevant.",
    "If someone is fleeing abuse, use a safe phone and keep their location private.",
)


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


def referral_card(item, region, styles, pocket):
    name = Paragraph(escape(item["name"]), styles["name"])
    details = [escape(" · ".join(item["categories"]))]
    if item["phone"]:
        details.append(f'<b>{escape(item["phone"])}</b>')

    source = item["sourceUrl"] or region["referral"]
    # On pocket panels, use the space for the phone number when one is available.
    if not pocket or not item["phone"]:
        if pocket:
            source_label = urlsplit(source).netloc
        else:
            source_label = source.removeprefix("https://").removeprefix("http://")
        details.append(f'<link href={quoteattr(source)}>{escape(source_label)}</link>')

    body = [Paragraph(" · ".join(details), styles["details"])]
    if item["publicAddress"]:
        body.append(Paragraph(escape(item["publicAddress"]), styles["body"]))
    body.append(Paragraph(escape(item["intakeInstructions"]), styles["body"]))
    if item.get("lastHumanReviewDate") and item.get("reviewedBy"):
        review = f'Human reviewed {item["lastHumanReviewDate"]} by {item["reviewedBy"]}'
        body.append(Paragraph(escape(review), styles["details"]))
    return KeepTogether([name, *body])


def guide_story(region, shared_referrals, reviewed, identity, pocket):
    styles = guide_styles(pocket)
    region_url = f'cabletow.help/{region["slug"]}/index.html'
    region_link = f'<link href="https://{escape(region_url)}">{escape(region_url)}</link>'
    story = [
        Paragraph("CABLE TOW", styles["details"]),
        Paragraph("Community assistance &amp; emergency referrals", styles["title"]),
        Paragraph(f'<b>{escape(region["name"])}, {escape(region["state"])}</b>', styles["body"]),
        Paragraph("<b>911</b> Immediate danger or medical emergency", styles["body"]),
        Paragraph("<b>211</b> Shelter, food and community referrals", styles["body"]),
        Paragraph("<b>988</b> Suicide and emotional crisis support", styles["body"]),
        Paragraph(CALL_FIRST, styles["body"]),
        Paragraph(region_link, styles["body"]),
        Paragraph(f"Source review {escape(reviewed)}. {REVIEW_NOTE}", styles["details"]),
    ]
    local = region["items"]
    sections = [("Local referrals", local), ("Help in every region", shared_referrals)]
    if pocket:
        # Reserve the cover, shared contacts panel, and back cover.
        # Divide local listings evenly across the remaining panels, rounding up.
        sections = [("Help in every region", shared_referrals)]
        next_item = 0
        local_panels = min(len(local), LOCAL_PANELS_PER_BOOKLET)
        for panels_left in range(local_panels, 0, -1):
            count = (len(local) - next_item + panels_left - 1) // panels_left
            sections.append(("Local referrals", local[next_item : next_item + count]))
            next_item += count

    for heading, items in sections:
        if items:
            if pocket:
                story.append(PageBreak())
            story.append(Paragraph(heading, styles["section"]))
            story.extend(referral_card(item, region, styles, pocket) for item in items)

    if pocket:
        story.append(PageBreak())
    story.append(Paragraph("Helping someone?", styles["section"]))
    if pocket:
        for number, instruction in enumerate(REFERRAL_CHECKLIST, start=1):
            story.append(Paragraph(f"<b>{number}.</b> {instruction}", styles["body"]))
        story.append(Paragraph(CALL_FIRST, styles["body"]))
        story.append(Paragraph(region_link, styles["body"]))
    else:
        story.append(Paragraph(HELPING, styles["body"]))
    story.extend([
        Paragraph(f'<b>{escape(identity["motto"])}</b>', styles["body"]),
        Paragraph(escape(identity["dedication"]), styles["details"]),
    ])
    return story


def render_guide(target, region, shared_referrals, reviewed, identity, pocket=False):
    paper = (PANEL_WIDTH, PANEL_HEIGHT) if pocket else letter
    margin = 20 if pocket else 36
    title = f'{region["name"]} | Cable Tow {"pocket" if pocket else "full-size"} guide'
    document = SimpleDocTemplate(
        target,
        pagesize=paper,
        title=title,
        author="Cable Tow",
        leftMargin=margin,
        rightMargin=margin,
        topMargin=margin,
        bottomMargin=margin + 8,
    )

    def page_footer(canvas, page):
        canvas.setFont("Helvetica", 8 if pocket else 9)
        canvas.setFillColor(colors.HexColor("#353535"))
        canvas.drawString(margin + 6, margin - 5, f"Cable Tow  /  Source review {reviewed}")
        canvas.drawRightString(paper[0] - margin - 6, margin - 5, str(page.page))

    story = guide_story(region, shared_referrals, reviewed, identity, pocket)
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


def impose_booklet(logical_pdf, target, region):
    """Put two folded strips on each sheet, with duplex long-edge page order."""
    pages = PdfReader(logical_pdf).pages
    # Round up to whole sheets so unused panels can be left blank.
    sheet_count = (len(pages) + PANELS_PER_SHEET - 1) // PANELS_PER_SHEET
    panel_count = sheet_count * PANELS_PER_SHEET
    writer = PdfWriter()
    writer.add_metadata({
        "/Title": f'{region["name"]} | Cable Tow pocket guide',
        "/Author": "Cable Tow",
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
    identity = data["identity"]
    shared = data["sharedReferrals"]
    reviewed = data["reviewed"]
    for region in data["regions"]:
        folder = output / region["slug"]
        render_guide(str(folder / "guide.pdf"), region, shared, reviewed, identity)

        logical_pdf = BytesIO()
        render_guide(logical_pdf, region, shared, reviewed, identity, pocket=True)
        impose_booklet(logical_pdf, folder / "pocket-guide.pdf", region)


if __name__ == "__main__":
    main()
