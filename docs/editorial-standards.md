# Editorial and verification standards

Publish referrals that help someone take a practical next step. Write in plain
language and describe people with dignity. Prioritize services that people in the
region can reach and explain any restrictions that affect how to get help.

## What to include

- Use the provider's name, public intake phone number or website, and the steps
  someone can take to ask for help. Distinguish a direct intake line from a general
  referral line.
- Include eligibility, hours, appointment requirements, or accessibility details
  when they affect intake and you can verify them. Use an official provider or
  government page for the source when available.
- Use only addresses the provider publishes for public access. For confidential
  services, share the public hotline or intake process and leave the address blank.
- Describe whether someone should call, schedule an appointment, or go to a public
  intake location. Avoid promising shelter, placement, financial aid, or a response
  from any provider. For seasonal services, explain how to check current operations.

## How to verify a change

1. Check the provider's public source. Confirm the listing serves the region and
   that the contact information leads to the described service.
2. Call the public intake number when feasible to confirm details that affect travel,
   eligibility, or safety. If something remains uncertain, leave the field blank or
   explain what the reader should confirm before traveling.
3. After a person checks the listing, set `lastHumanReviewDate` to the day they
   reviewed it (`YYYY-MM-DD`) and `reviewedBy` to the name or handle they choose
   to have published. Use `""` in both fields until there is a human review. If an
   intake number, address, eligibility rule, or other substantial detail changes,
   update both fields after a fresh review or clear both until one is complete.
4. In the pull request, describe what was verified and how, and include the public
   sources. The “Human reviewed” label records who checked the listing and when.
   Readers should still confirm intake and availability with the provider. Leave the
   directory-wide source review date unchanged for an individual correction.

The automated checks validate the data and build the site and guides. A reviewer
checks the evidence and wording before merging. Check addresses and intake
instructions especially carefully because printed guides can remain in circulation
after a listing changes.

## Starting points and intake contacts

A region's optional `startingPoints` object explicitly selects a service for a
particular need. Use a service with a clear, relevant public intake route and a
scope suitable for the section. A specialized shelter is not automatically the
best first contact for food, and specialized crisis support is not automatically
the starting point for every emotional crisis. Explain the source and reasoning
in the PR. If a suitable starting point has not been established, omit the entry;
the website will show the resources without a recommendation badge.

The “Start here” label is an editorial navigation choice. It does not mean a
human has called the service, that intake is open, or that assistance is available.
Keep human-review fields separate and unchanged unless a person reviews the entry.

Use `coordinator: true` for public intake or referral contacts and describe their
specific remit. State important restrictions before someone calls or travels.
An assessment, waitlist, referral, ongoing casework and confirmed placement are
different outcomes. Do not imply a provider takes responsibility for someone's
care unless the published service supports that claim.

`hours` and `eligibility` are optional published facts, not live status. When
moving these details out of `intakeInstructions`, retain them in the structured
fields so both printed formats continue to include them. Need-specific website
instructions must not contradict the general description used in print.

## Privacy

Discuss public service information only in the dataset, issues, and pull requests.
Leave out names or contact details of people seeking help, case histories, and
confidential locations. A correction can identify the provider and the incorrect
listing without recounting anyone's circumstances. Use only a reviewer name or
handle that the reviewer has agreed to share publicly.
