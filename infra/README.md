# AWS infrastructure

Terraform defines a private S3 origin, a CloudFront distribution, an ACM certificate in `us-east-1`, and IPv4 and IPv6 aliases in the existing public Route 53 hosted zone for `cabletow.help`. CloudFront signs origin requests and the bucket policy grants read access to that distribution. CloudFront redirects HTTP to HTTPS and serves `/` as `index.html`. Regional pages use paths such as `/antelope-valley/index.html`.

## Plan the infrastructure

Use Terraform 1.10 or later and authenticate to the AWS account that owns the publicly delegated `cabletow.help` hosted zone. Check that the zone's assigned nameservers match the public delegation. If the zone already has apex A or AAAA records, review them before applying the stack.

Use an existing private, versioned S3 bucket for Terraform state, or create one separately with S3 Block Public Access enabled. Keep it separate from the site bucket. The backend uses encryption and S3 lockfiles. Use AWS credentials from your profile or environment.

From the repository root, substitute the state bucket's name and region, then initialize and plan.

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

## Site publishing

Terraform outputs `site_bucket`, `distribution_id`, and `site_url`. The deploy workflow will use the bucket and distribution ID to upload the contents of `dist/` and invalidate CloudFront after a successful upload. Site publishing can use a separate AWS role scoped to those resources. It does not require access to Terraform state or permission to change DNS or infrastructure.
