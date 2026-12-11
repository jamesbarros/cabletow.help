# Cable Tow · cabletow.help

Practical community referrals for people in need and those helping them. Initial
coverage: Glendale/Burbank/Pasadena, Antelope Valley, and Phoenix/Maricopa County.

## Build and preview

Requires Node.js 20+ and Python 3.12 or later. Install the PDF build dependencies
in a virtual environment once per checkout.

```sh
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r requirements.txt
node build.mjs
python3 -m http.server 8000 --directory dist
```

Open http://localhost:8000. See the [AWS infrastructure instructions](infra/README.md)
for the Terraform stack that serves `dist/` through S3 and CloudFront. Explicit
`index.html` paths work without URL rewrites.

Each region's page has links to open, print, or download both PDFs. The build
creates them in `dist/<region>/` from the same referrals as the website. Print
the full-size guide on US Letter paper. For the pocket booklet, print at actual
size on US Letter, double-sided, flipping on the long edge. Cut each sheet across
its horizontal center, fold each strip in half, and nest the strips in page order.

## Maintain resources

Edit referrals in the corresponding file under `regions/`.

| Area                                         | File                                                           |
| -------------------------------------------- | -------------------------------------------------------------- |
| Glendale, Burbank, and Pasadena              | [`regions/glendale.json`](regions/glendale.json)               |
| Lancaster, Palmdale, and the Antelope Valley | [`regions/antelope-valley.json`](regions/antelope-valley.json) |
| Phoenix and surrounding Maricopa County      | [`regions/phoenix.json`](regions/phoenix.json)                 |
| Referrals shown in every region              | [`regions/shared.json`](regions/shared.json)                   |

Each referral is a JSON object with named fields. For example, an entry in
`regions/shared.json` looks like this.

```json
{
  "name": "Suicide & Crisis Lifeline",
  "categories": ["Crisis"],
  "phone": "988",
  "publicAddress": "",
  "intakeInstructions": "Call or text for immediate emotional crisis support.",
  "sourceUrl": "https://988lifeline.org/"
}
```

Add each category as a separate string. Keep telephone numbers in quotes. Use `""` for
an unconfirmed phone number or an unconfirmed or confidential address. When `sourceUrl`
is `""`, the site links to the region's general referral page.

Use one word or a hyphenated label per category, and match the capitalization of
existing categories. Use a full `https://` or `http://` address for links. Phone numbers
can be three-digit service numbers or ten-digit US numbers with an optional `+1`. Put
any extension in `intakeInstructions`.

To add a region, copy an existing region file to `regions/<slug>.json`, fill in its
name, state, referral URL, and listings, and add the slug to
[`regions/index.json`](regions/index.json). Use lowercase letters and hyphens for the
slug, which becomes part of the public URL. The index also defines the order on the
homepage and holds the directory-wide review date.

Review each source and call providers before changing the review date. Never publish
confidential shelter addresses or imply real-time bed availability. Keep personal data
out of issues and corrections.

## Check a contribution

Run these commands from the repository root before opening a pull request.

```sh
node validate-resources.mjs
node build.mjs
```

The validator reports the file, referral, and field to fix. For example,
`regions/glendale.json: Referral 1 ("Ascencia") · phone · Put the phone number in quotes, for example "211".`
GitHub runs the same checks on pull requests to `main`. A passing check confirms the
data format and site build. Review contact details, intake instructions, and which
addresses can be published before approving a change.

Initial source review: 2026-12-10; phone verification pending. This is a starter
directory, not exhaustive. Future work: per-entry verification dates, Spanish
translation and offline access. No analytics or JavaScript required on the public site.
