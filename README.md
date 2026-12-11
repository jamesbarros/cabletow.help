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

resources.json is the source of truth. Each entry is an array of name, pipe-separated categories, telephone (empty if not confirmed), public address (empty if not confirmed or confidential), intake instructions, and source URL. Shared entries appear in every region. Review each source and call providers before changing the review date. Never publish confidential shelter addresses or imply real-time bed availability. Do not include personal data in issues or corrections.

Initial source review: 2026-12-10; phone verification pending. This is a starter directory, not exhaustive. Future work: per-entry verification dates, Spanish translation, offline access, printable pocket guides, automated validation and Terraform deployment. No analytics or JavaScript required on the public site.
