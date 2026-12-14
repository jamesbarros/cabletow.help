# AWS infrastructure

Terraform defines a private S3 origin, a CloudFront distribution, an ACM certificate in
`us-east-1`, and IPv4 and IPv6 aliases in the existing public Route 53 hosted zone for
`cabletow.help`. CloudFront signs origin requests and the bucket policy grants read
access to that distribution. CloudFront redirects HTTP to HTTPS and serves `/` as
`index.html`. Regional pages use paths such as `/antelope-valley/index.html`.

## Regional subdomains

The configuration adds HTTPS city shortcuts using one wildcard certificate, a
wildcard CloudFront alias, wildcard IPv4/IPv6 DNS records, and a small CloudFront
Function. These are infrastructure changes: merging the PR or publishing the
site does **not** activate them. Apply Terraform separately as described below.

After activation, append `.cabletow.help` to any name in this table. Each region's
existing slug is also an alias, including hyphenated names such as `santa-fe`.

| Region | Shortcuts | Canonical page |
| --- | --- | --- |
| Glendale, Burbank and Pasadena | `glendale`, `burbank`, `pasadena` | `/glendale/index.html` |
| Antelope Valley | `av`, `antelopevalley`, `lancaster`, `palmdale` | `/antelope-valley/index.html` |
| Phoenix | `phoenix` | `/phoenix/index.html` |
| Boise | `boise` | `/boise/index.html` |
| Humboldt County | `humboldt` | `/humboldt/index.html` |
| Folsom | `folsom` | `/folsom/index.html` |
| San Francisco | `sf`, `sanfrancisco` | `/san-francisco/index.html` |
| Sacramento | `sac`, `sacramento` | `/sacramento/index.html` |
| Simi Valley, Moorpark and Thousand Oaks | `simivalley`, `moorpark`, `thousandoaks`, `eastventura` | `/east-ventura/index.html` |
| Kingman | `kingman` | `/kingman/index.html` |
| Yavapai County | `yavapai` | `/yavapai/index.html` |
| Santa Barbara | `santabarbara` | `/santa-barbara/index.html` |
| Santa Fe | `santafe` | `/santa-fe/index.html` |
| Nashville | `nashville` | `/nashville/index.html` |

Requests for `/` or `/index.html` on a known subdomain receive a permanent HTTPS
redirect to the region's existing page. Other paths stay the same on the main
domain, so `/about.html`, `/style.css`, `/east-ventura/guide.pdf`, and
`/east-ventura/pocket-guide.pdf` still work. Query parameters, including repeated
values, are preserved. Unknown subdomains redirect to the main region chooser.
The apex site and CloudFront's own hostname pass through unchanged.

The redirects run at CloudFront; visitors need no browser JavaScript. Regional
content and guides continue to use the same existing files and canonical URLs.

### Activate the shortcuts on the existing stack

After merging and pulling `main`, use the existing AWS profile and state bucket:

```sh
export AWS_PROFILE=cabletow
aws sso login --profile cabletow
aws sts get-caller-identity
terraform -chdir=infra init \
  -backend-config='bucket=terraform-726930564522-us-east-1-an' \
  -backend-config='region=us-east-1'
terraform -chdir=infra fmt -check
terraform -chdir=infra validate
node --test infra/regional-redirect.test.mjs
terraform -chdir=infra plan -out=regional-subdomains.tfplan
```

Confirm the account is `726930564522` and review the saved plan. Expect a
replacement ACM certificate and certificate validation, an update to the existing
CloudFront distribution, a CloudFront Function, and two wildcard DNS records.
The apex and wildcard certificate names share ACM's existing DNS validation
record. The site bucket and deployment role should remain unchanged. Investigate
unexpected replacements or deletions before applying.

```sh
terraform -chdir=infra apply regional-subdomains.tfplan
curl -I https://simivalley.cabletow.help/
curl -I https://moorpark.cabletow.help/
curl -I https://thousandoaks.cabletow.help/
curl -I https://cabletow.help/east-ventura/index.html
```

The first three requests should return `301` with
`Location: https://cabletow.help/east-ventura/index.html`; the existing regional
page should return `200`. Allow time for certificate validation, CloudFront
deployment and DNS propagation. Keep the saved plan local; do not commit it.

### Maintain the alias list

Edit [`region-subdomains.json`](region-subdomains.json): each key is a published
region slug, and its value lists additional lowercase DNS labels. An empty list
still enables the region slug as a hostname. Keep one entry for every region in
`regions/index.json`; aliases must be unique across regions.

Run `node --test infra/regional-redirect.test.mjs` from the repository root.
The same check runs on pull requests and checks the mapping, redirects, and
CloudFront's function size limit. Alias changes require a Terraform plan and apply
to publish the updated function, but no separate certificate or DNS record per
city. The site's deployment role has no infrastructure permissions.

## Plan the infrastructure

Use Terraform 1.10 or later and authenticate to the AWS account that owns the publicly
delegated `cabletow.help` hosted zone. Check that the zone's assigned nameservers match
the public delegation. If the zone already has apex A or AAAA records, review them
before applying the stack.

Use an existing private, versioned S3 bucket for Terraform state, or create one
separately with S3 Block Public Access enabled. Keep it separate from the site bucket.
The backend uses encryption and S3 lockfiles. Use AWS credentials from your profile or
environment.

From the repository root, substitute the state bucket's name and region, then initialize
and plan.

```sh
terraform -chdir=infra init \
  -backend-config='bucket=YOUR_STATE_BUCKET' \
  -backend-config='region=YOUR_STATE_BUCKET_REGION'
terraform -chdir=infra plan -out=production.tfplan
```

After reviewing the plan, apply it from the same checkout.

```sh
terraform -chdir=infra apply production.tfplan
```

## Enable automatic site publishing

Apply the Terraform changes and configure the repository variables before merging the
pull request that adds the deploy workflow. The merge itself triggers the first deploy.

1. Sign in with the AWS profile you used to set up the infrastructure. If GitHub's
   `token.actions.githubusercontent.com` OIDC provider already exists in your AWS
   account and is managed elsewhere, set `existing_github_oidc_provider_arn` in your
   Terraform variables. The existing provider must include the `sts.amazonaws.com`
   audience. Otherwise, Terraform creates the provider.
2. Review and apply the Terraform plan. For an existing Cable Tow stack, expect the
   deployment role and its policy, plus the OIDC provider if needed. Investigate any
   proposed changes to the site bucket, distribution, or DNS before applying.
3. In GitHub, open **Settings → Secrets and variables → Actions → Variables** and add
   these repository variables using `terraform -chdir=infra output -raw OUTPUT_NAME`.

   | GitHub repository variable   | Terraform output  |
   | ---------------------------- | ----------------- |
   | `AWS_DEPLOY_ROLE_ARN`        | `deploy_role_arn` |
   | `SITE_BUCKET`                | `site_bucket`     |
   | `CLOUDFRONT_DISTRIBUTION_ID`   | `distribution_id` |

4. Merge the pull request and verify the **Deploy site** run under **Actions**. Once
   the invalidation completes, open the public site using the `site_url` output.

GitHub Actions exchanges an OIDC token from `jamesbarros/cabletow.help` on `main` for
temporary AWS credentials. The role can list and publish objects in the site bucket
and invalidate the site's CloudFront cache. Keep the site bucket dedicated to compiled
site files because deployment removes objects absent from `dist/`.

Each push to `main` runs validation and builds the site before publishing. To retry a
failed deploy, rerun the current `main` run or use **Actions → Deploy site → Run
workflow** on `main`. Deployments run one at a time and skip commits that are no longer
at the tip of `main`.
