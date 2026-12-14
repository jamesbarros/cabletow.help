# Cable Tow · cabletow.help

**Extending the reach of our charity.**

We cannot always provide the help someone needs, but we can help them find it.
Cable Tow connects people experiencing hardship and those helping them with
community organizations equipped to respond. The mobile-friendly directory and
its full-size and pocket guides are free to use.

## How it started

CableTow.help was vibe coded in a single evening while its founder was sick
enough to feel nearly delirious. ChatGPT helped build the site and populate
the initial referrals. Help with the code or with verifying local resources
is greatly appreciated.

## Founding philosophy

Freemasonry teaches us to offer what help we can within our means and to regard
humanity as one family. Three symbols guide the project. The **cable tow** gives
the project its name and reminds us of the limits of what we can do. The **level**
governs how we treat people, as equals. The **trowel** describes the work of
building connections through brotherly love.

Cable Tow is secular and open to everyone, regardless of faith, affiliation, or
circumstance. **Charity within our means. Compassion without measure.**

Dedicated to those who find themselves in need, to those who labor to relieve
their suffering, and to those who, finding themselves unable to offer relief
directly, nevertheless endeavor to be of service.

## Communities served

| Area                                                     | Referral file |
| -------------------------------------------------------- | --- |
| Glendale, Burbank, and Pasadena, California              | [`regions/glendale.json`](regions/glendale.json) |
| Lancaster, Palmdale, and the Antelope Valley, California | [`regions/antelope-valley.json`](regions/antelope-valley.json) |
| Phoenix and surrounding Maricopa County, Arizona         | [`regions/phoenix.json`](regions/phoenix.json) |
| Boise and surrounding Ada County, Idaho                  | [`regions/boise.json`](regions/boise.json) |
| Humboldt County, California                              | [`regions/humboldt.json`](regions/humboldt.json) |
| Folsom, California                                       | [`regions/folsom.json`](regions/folsom.json) |
| San Francisco, California                                | [`regions/san-francisco.json`](regions/san-francisco.json) |
| Sacramento, California                                   | [`regions/sacramento.json`](regions/sacramento.json) |
| Simi Valley, Moorpark, and Thousand Oaks, California     | [`regions/east-ventura.json`](regions/east-ventura.json) |
| Kingman, Arizona                                         | [`regions/kingman.json`](regions/kingman.json) |
| Yavapai County, Arizona                                  | [`regions/yavapai.json`](regions/yavapai.json) |
| Santa Barbara, California                                | [`regions/santa-barbara.json`](regions/santa-barbara.json) |
| Santa Fe, New Mexico                                     | [`regions/santa-fe.json`](regions/santa-fe.json) |
| Nashville, Tennessee                                     | [`regions/nashville.json`](regions/nashville.json) |

## Build and preview

Requires Node.js 20+ and Python 3.12 or later. Install the PDF build dependencies
in a virtual environment once per checkout.

```sh
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r requirements.txt
node validate-resources.mjs
node build.mjs
python3 -m http.server 8000 --directory dist
```

Open http://localhost:8000. GitHub is the source of truth for referral data, the
build, and infrastructure. GitHub Actions checks pull requests and publishes the
static files built from `main`. Terraform manages the private S3 origin,
CloudFront distribution, and related AWS resources. See the [AWS infrastructure
instructions](infra/README.md). Explicit `index.html` paths work without URL rewrites.

Each region's page has one link per PDF. Open the guide, then print or save it
from your PDF viewer. The build creates both guides in `dist/<region>/` from the
same referrals as the website. Print the full-size guide on US Letter paper.
For the pocket booklet, print at actual size on US Letter, double-sided,
flipping on the long edge. Cut each sheet across its horizontal center, fold
each strip in half, and nest the strips in page order.

### Where to make changes

| To change | Edit |
| --- | --- |
| Region names and referrals | [`regions/`](regions/) |
| Website layout, wording, header, footer, and referral cards | [`site/`](site/) |
| Wording shared by the website and printed guides | [`site/identity.json`](site/identity.json) |
| Need labels, visible navigation groups, and contextual guidance | [`site/needs.json`](site/needs.json), [`site/need-groups.json`](site/need-groups.json), [`site/need-guidance.json`](site/need-guidance.json) |
| Website styling | [`style.css`](style.css) |
| Printed guide wording, header, footer, and referral blocks | [`print-templates/`](print-templates/) |
| PDF page sizes, fonts, and booklet page order | [`build-guides.py`](build-guides.py) |
| Referral data rules and error messages | [`validate-resources.mjs`](validate-resources.mjs) |
| PR checks or deployment | [`.github/workflows/`](.github/workflows/) |
| AWS infrastructure | [`infra/`](infra/) |
| Regional subdomain aliases | [`infra/region-subdomains.json`](infra/region-subdomains.json) |

### Edit templates

Website templates are plain HTML. [`site/page.html`](site/page.html) combines
the header, page content, and footer. The home, About, regional, and referral
files use named `<template id="…">` blocks for repeatable content. A
`{{field}}` inserts text and `{{{block}}}` inserts already-rendered HTML.
Keep the block IDs and placeholder names when editing the surrounding text.

The print templates use a small subset of HTML for the PDF builder.

| Print block | File |
| --- | --- |
| Guide header, emergency numbers, call-first note, and region link | [`header.html`](print-templates/header.html) |
| Referral name, categories, phone, source, address, intake, and review | [`referral.html`](print-templates/referral.html) |
| Local and shared referral headings | [`sections.html`](print-templates/sections.html) |
| Helping instructions, pocket checklist, motto, and dedication | [`helping.html`](print-templates/helping.html) |
| Page footer, page number, and PDF title and author | [`footer.html`](print-templates/footer.html) |

Use `<p>`, `<h1>`, `<h2>`, or `<h3>` for print blocks and `<b>`, `<i>`,
`<a>`, `<span>`, or `<br />` within a paragraph. Close each tag and write
literal ampersands as `&amp;`. `data-if="field"` shows a block when the field
has a value, and `data-unless="field"` does the reverse. For example,
`data-if="pocket"` shows a paragraph only in the pocket booklet.
`data-include` reuses a named block, such as the call-first note. In the footer,
the first paragraph goes on the left and the second goes on the right.

Run `node build.mjs` after an edit, then preview the changed pages or PDFs in
`dist/`. Check both PDF formats when changing printed text. Longer copy can
affect pagination, especially in the pocket booklet. Commit the templates and
data so the build can regenerate the output.

## Maintain resources

We’re looking for human contributors to review local referrals and keep them
current. Checking a public source, calling a provider, or reporting a single
outdated listing all help.

You can suggest a correction through a regional steward where one is available,
or open a GitHub issue with the region, provider, proposed correction, and public
source. If you are comfortable editing the data, open a pull request against
`main`. The [regional stewardship model](docs/regional-stewardship.md) describes
how community groups and individuals can take part.

Find your [region's file](#communities-served) to edit local referrals. Edit
[`regions/shared.json`](regions/shared.json) for referrals shown in every region.

Each referral is a JSON object with named fields. For example, an entry in
`regions/shared.json` looks like this.

```json
{
  "name": "Suicide & Crisis Lifeline",
  "categories": ["Crisis"],
  "phone": "988",
  "publicAddress": "",
  "intakeInstructions": "Call or text for immediate emotional crisis support.",
  "sourceUrl": "https://988lifeline.org/",
  "lastHumanReviewDate": "",
  "reviewedBy": ""
}
```

Add each category as a separate string. Keep telephone numbers in quotes. Use `""` for
an unconfirmed phone number or an unconfirmed or confidential address. When `sourceUrl`
is `""`, the site links to the region's general referral page.

Use one word or a hyphenated label per category, and match the capitalization of
existing categories. Use a full `https://` or `http://` address for links. Phone numbers
can be three-digit service numbers or ten-digit US numbers with an optional `+1`. Put
any extension in `intakeInstructions`.

Optional `hours` and `eligibility` fields pull published constraints into labeled
rows on the website and into both PDF formats. Use them only for information the
provider publishes. They do not indicate live availability or that a service is
open now. Leave the fields out when information is unknown.

For a coordinator, optional `scope` gives a concise description of the specific
intake or referral service, such as “Housing assessment and referrals”. It appears
under the service name in the local intake contacts section.

For a service with several categories, `instructionsByNeed` can give a reader
the relevant next step without repeating an unrelated program description:

```json
"instructionsByNeed": {
  "Housing": "Press 1 and ask for help applying for housing.",
  "Hygiene": "Press 1 and ask about hygiene supplies. Confirm whether showers are available."
}
```

These keys must also appear in the referral's `categories`. The website uses
the matching instructions; print guides retain the general `intakeInstructions`.
Keep that general description complete enough to stand alone.

Each region can explicitly identify a starting point for a need:

```json
"startingPoints": {
  "Food": "Food for People — Countywide Pantry Network"
}
```

Use the exact name of an existing local or shared service in that category.
This moves the service to the top of that section and adds “Start here”. Without
an explicit selection, no recommendation badge appears. Select a service whose
scope matches the need and explain the evidence in the PR; file order and human
review dates do not determine recommendations. See the
[editorial standards](docs/editorial-standards.md#starting-points-and-intake-contacts).

The shared community referral entry has `generalReferral: true`. It remains in
printed guides, while the website presents it in the start panel and contextual
fallback links rather than duplicating its full card in every category.

Leave `lastHumanReviewDate` and `reviewedBy` as `""` until a person checks the
listing. After a review, enter the date in `YYYY-MM-DD` format and the reviewer's
chosen public name or handle. Both appear on the site and in the PDFs. Keep
personal contact information out of the reviewer field. See the [editorial
standards](docs/editorial-standards.md#how-to-verify-a-change) for what to check.

To add a region, copy an existing region file to `regions/<slug>.json`, fill in its
name, state, referral URL, and listings, and add the slug to
[`regions/index.json`](regions/index.json). Use lowercase letters and hyphens for the
slug, which becomes part of the public URL. The index holds the directory-wide
review date. The homepage groups guides by state and sorts both states and
guides alphabetically by their displayed names.

Follow the [editorial and verification standards](docs/editorial-standards.md).
Check the provider's public source and call to confirm intake details when
possible. Record what you checked in the pull request. The directory-wide date
records a review of published sources. Never use it to imply every entry was
confirmed by phone or that shelter availability is live.

## Check a contribution

Run these commands from the repository root before opening a pull request.

```sh
node validate-resources.mjs
node --test test-resources.mjs
node --test infra/regional-redirect.test.mjs
node build.mjs
python3 test-site.py
```

The validator reports the file, referral, and field to fix. For example,
`regions/glendale.json: Referral 1 ("Ascencia") · phone · Put the phone number in quotes, for example "211".`
GitHub runs the same checks on pull requests to `main`. A passing check confirms the
data format, regional alias mapping, redirects, and site build. Review contact details, intake instructions, and which
addresses can be published before approving a change.

Initial source review was December 10, 2026. Phone verification is pending.

## Privacy and limits

The public site has no advertising, analytics, tracking scripts, or registration.
The directory, call links, and PDF downloads work without JavaScript. Some links
go to provider or map websites with their own privacy practices. Keep personal
information and confidential locations out of the directory and its public issue
tracker.

Cable Tow provides referrals. It does not provide shelter, financial assistance,
professional services, or emergency response. Call providers to confirm intake
and availability before traveling.

## Roadmap

The website and both US Letter print formats are implemented in the build. The
[project roadmap](docs/roadmap.md) tracks planned print materials, educational
guides, accessibility, and how to put the stewardship model into practice.

## Local guides, navigation, and pocket selections

Regional pages begin with locally maintained guides, credited to their publishers.
Add these to the region's `guides` array using `name`, `publisher`, and `url`.
Link to the publisher's current download page when available.

Set `coordinator` to `true` on referrals that help people navigate services.
Explain who the line serves, the type of assessment or support available, and
how to start. Call together with the person's permission. Confirm whether the
provider can speak with them directly and what follow-up it offers.

Set `pocket` to `true` for essential street resources. Prioritize shelter intake,
food, safety, hygiene, urgent healthcare, and referral help. Set it to `false`
for entries that belong only in the full directory. The full-size guide includes
all referrals and the local guide links. A missing `pocket` field keeps an older
entry in the booklet. A missing `coordinator` field defaults to false.

Check the printed booklets after changing selections. Keep human review dates
blank until a person verifies the listing, and confirm seasonal services before
traveling. Coordinated entry and referral services can involve appointments,
longer interviews, waitlists, or eligibility checks.

Regional pages use the need labels and order in `site/needs.json`. Within each
need, the first referral in the regional data is marked “Try this first”. Review
that ordering for the population served and the published intake process.
Additional listings and 211 provide fallbacks. Pocket covers point to local
contacts first, and each selected entry has a plain-language need label. Keep
instructions explicit about calling, booking, joining a waitlist, or visiting.
