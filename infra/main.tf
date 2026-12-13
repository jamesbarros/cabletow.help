terraform {
  required_version = ">= 1.10, < 2.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  backend "s3" {
    key          = "cabletow.help/production.tfstate"
    encrypt      = true
    use_lockfile = true
  }
}

provider "aws" {
  # CloudFront requires its ACM viewer certificate to be in us-east-1.
  region = "us-east-1"

  default_tags {
    tags = {
      Project   = "Cable Tow"
      ManagedBy = "Terraform"
    }
  }
}

locals {
  domain            = "cabletow.help"
  origin_id         = "cable-tow-site"
  region_subdomains = jsondecode(file("${path.module}/region-subdomains.json"))
  region_aliases = merge([
    for region, aliases in local.region_subdomains : {
      for alias in setunion(toset(aliases), toset([region])) : alias => region
    }
  ]...)

  # ACM uses the same DNS validation record for the apex and its wildcard.
  # Keep the existing record's Terraform address when adding the wildcard.
  certificate_validation = one([
    for option in aws_acm_certificate.site.domain_validation_options : option
    if option.domain_name == local.domain
  ])
}

data "aws_caller_identity" "current" {}

data "aws_route53_zone" "site" {
  name         = local.domain
  private_zone = false
}

resource "aws_s3_bucket" "site" {
  bucket = "cabletow-help-site-${data.aws_caller_identity.current.account_id}"
}

resource "aws_s3_bucket_public_access_block" "site" {
  bucket                  = aws_s3_bucket.site.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_acm_certificate" "site" {
  domain_name               = local.domain
  subject_alternative_names = ["*.${local.domain}"]
  validation_method         = "DNS"

  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_route53_record" "certificate_validation" {
  zone_id = data.aws_route53_zone.site.zone_id
  name    = local.certificate_validation.resource_record_name
  type    = local.certificate_validation.resource_record_type
  records = [local.certificate_validation.resource_record_value]
  ttl     = 300
}

resource "aws_acm_certificate_validation" "site" {
  certificate_arn         = aws_acm_certificate.site.arn
  validation_record_fqdns = [aws_route53_record.certificate_validation.fqdn]
}

resource "aws_cloudfront_origin_access_control" "site" {
  name                              = "cabletow-help-s3"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

resource "aws_cloudfront_function" "regional_redirect" {
  name    = "cabletow-regional-redirect"
  runtime = "cloudfront-js-2.0"
  comment = "Redirect regional aliases to their canonical Cable Tow pages"
  publish = true
  code = templatefile("${path.module}/regional-redirect.js.tftpl", {
    domain  = local.domain
    aliases = jsonencode(local.region_aliases)
  })
}

resource "aws_cloudfront_distribution" "site" {
  enabled             = true
  is_ipv6_enabled     = true
  aliases             = [local.domain, "*.${local.domain}"]
  default_root_object = "index.html"
  price_class         = "PriceClass_100"

  origin {
    domain_name              = aws_s3_bucket.site.bucket_regional_domain_name
    origin_id                = local.origin_id
    origin_access_control_id = aws_cloudfront_origin_access_control.site.id
  }

  default_cache_behavior {
    target_origin_id       = local.origin_id
    viewer_protocol_policy = "redirect-to-https"
    allowed_methods        = ["GET", "HEAD"]
    cached_methods         = ["GET", "HEAD"]
    compress               = true

    # AWS managed CachingOptimized policy. Cookies and query strings are excluded.
    cache_policy_id = "658327ea-f89d-4fab-a63d-7e88639e58f6"

    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.regional_redirect.arn
    }
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    acm_certificate_arn      = aws_acm_certificate_validation.site.certificate_arn
    ssl_support_method       = "sni-only"
    minimum_protocol_version = "TLSv1.2_2021"
  }
}

data "aws_iam_policy_document" "site" {
  statement {
    sid       = "AllowCloudFrontToReadSite"
    actions   = ["s3:GetObject"]
    resources = ["${aws_s3_bucket.site.arn}/*"]

    principals {
      type        = "Service"
      identifiers = ["cloudfront.amazonaws.com"]
    }

    condition {
      test     = "StringEquals"
      variable = "AWS:SourceArn"
      values   = [aws_cloudfront_distribution.site.arn]
    }
  }
}

resource "aws_s3_bucket_policy" "site" {
  bucket = aws_s3_bucket.site.id
  policy = data.aws_iam_policy_document.site.json

  depends_on = [aws_s3_bucket_public_access_block.site]
}

resource "aws_route53_record" "site" {
  for_each = toset(["A", "AAAA"])

  zone_id = data.aws_route53_zone.site.zone_id
  name    = local.domain
  type    = each.value

  alias {
    name                   = aws_cloudfront_distribution.site.domain_name
    zone_id                = aws_cloudfront_distribution.site.hosted_zone_id
    evaluate_target_health = false
  }

  depends_on = [aws_s3_bucket_policy.site]
}

output "site_bucket" {
  description = "S3 bucket that receives the generated dist/ files."
  value       = aws_s3_bucket.site.bucket
}

output "distribution_id" {
  description = "CloudFront distribution ID for cache invalidations."
  value       = aws_cloudfront_distribution.site.id
}

output "site_url" {
  description = "Public HTTPS URL."
  value       = "https://${local.domain}"
}

# A single wildcard pair covers all city aliases, including future ones.
resource "aws_route53_record" "regional_subdomains" {
  for_each = toset(["A", "AAAA"])

  zone_id = data.aws_route53_zone.site.zone_id
  name    = "*.${local.domain}"
  type    = each.value

  alias {
    name                   = aws_cloudfront_distribution.site.domain_name
    zone_id                = aws_cloudfront_distribution.site.hosted_zone_id
    evaluate_target_health = false
  }

  depends_on = [aws_s3_bucket_policy.site]
}
