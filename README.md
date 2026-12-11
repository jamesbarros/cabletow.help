# Cable Tow · cabletow.help

Practical community referrals for people in need and those helping them. Initial coverage: Glendale/Burbank/Pasadena, Antelope Valley, and Phoenix/Maricopa County.

## Build and preview

Requires Node.js 20+; no dependencies.

```sh
node build.mjs
python3 -m http.server 8000 --directory dist
````

Open http://localhost:8000. Upload only dist/ to a private S3 bucket served through CloudFront with origin access control, HTTPS/ACM and DNS. No AWS resources are provisioned here. Explicit index.html paths work without URL rewrites.

## Maintain resources

Edit referrals in the corresponding file under `regions/`.

| Area | File |
| --- | --- |
| Glendale, Burbank, and Pasadena | [`regions/glendale.json`](regions/glendale.json) |
| Lancaster, Palmdale, and the Antelope Valley | [`regions/antelope-valley.json`](regions/antelope-valley.json) |
| Phoenix and surrounding Maricopa County | [`regions/phoenix.json`](regions/phoenix.json) |
| Referrals shown in every region | [`regions/shared.json`](regions/shared.json) |

Each entry is an array containing the name, pipe-separated categories, telephone, public address, intake instructions, and source URL. Use an empty string for a telephone number that has yet to be confirmed, or for an address that is unconfirmed or confidential.

To add a region, copy an existing region file to `regions/<slug>.json`, fill in its name, state, referral URL, and listings, and add the slug to [`regions/index.json`](regions/index.json). Use lowercase letters and hyphens for the slug, which becomes part of the public URL. The index also defines the order on the homepage and holds the directory-wide review date.

Review each source and call providers before changing the review date. Never publish confidential shelter addresses or imply real-time bed availability. Keep personal data out of issues and corrections.

Initial source review: 2026-12-10; phone verification pending. This is a starter directory, not exhaustive. Future work: per-entry verification dates, Spanish translation, offline access, printable pocket guides, automated validation and Terraform deployment. No analytics or JavaScript required on the public site.
