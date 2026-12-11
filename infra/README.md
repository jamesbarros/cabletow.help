# AWS infrastructure

Terraform defines a private S3 origin, a CloudFront distribution, an ACM certificate in
`us-east-1`, and IPv4 and IPv6 aliases in the existing public Route 53 hosted zone for
`cabletow.help`. CloudFront signs origin requests and the bucket policy grants read
access to that distribution. CloudFront redirects HTTP to HTTPS and serves `/` as
`index.html`. Regional pages use paths such as `/antelope-valley/index.html`.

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
