// Static site generator (Node.js 20+).
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const regionsDirectory = new URL("./regions/", import.meta.url);
const { reviewed, regions: regionSlugs } = readRegionFile("index.json");
const regions = regionSlugs.map((slug) => ({
  ...readRegionFile(`${slug}.json`),
  slug,
}));
const sharedReferrals = readRegionFile("shared.json");

const identity = {
  tagline: "Extending the reach of our charity.",
  motto: "Charity within our means. Compassion without measure.",
  promise: "We cannot always provide the help someone needs, but we can help them find it.",
  dedication:
    "Dedicated to those who find themselves in need, to those who labor to relieve their suffering, and to those who, finding themselves unable to offer relief directly, nevertheless endeavor to be of service.",
};

const htmlEntities = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function readRegionFile(filename) {
  const file = new URL(filename, regionsDirectory);
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => htmlEntities[character]);
}

function indentHtml(html, spaces) {
  const indent = " ".repeat(spaces);
  return html.replace(/^.+/gm, (line) => indent + line);
}

function renderPage(title, content, rootPath = "") {
  const pageTitle = escapeHtml(title);

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta name="referrer" content="no-referrer">
    <title>${pageTitle} | Cable Tow</title>
    <link rel="stylesheet" href="${rootPath}style.css">
  </head>
  <body>
    <header>
      <nav class="site-nav" aria-label="Site">
        <a href="${rootPath}index.html">Cable Tow · Home</a>
        <a href="${rootPath}about.html">About</a>
      </nav>
      <h1>${pageTitle}</h1>
    </header>
    <main>
      <aside class="emergency">
        <strong>Immediate danger or medical emergency? <a href="tel:911">Call 911</a>.</strong>
        <div class="actions">
          <a href="tel:211">Community help: 211</a>
          <a href="tel:988">Crisis: 988</a>
        </div>
      </aside>
${indentHtml(content, 6)}
    </main>
    <footer>
      <p>
        Free community referral directory. No religious affiliation or membership required to use it.
        Cable Tow does not provide shelter or emergency response. Availability is not live.
        Call before traveling.
      </p>
      <small>
        Directory source review: ${escapeHtml(reviewed)}. Confirm details with the provider.
        <a href="${rootPath}about.html#contribute">Help review listings</a>.
        <a href="https://github.com/jamesbarros/cabletow.help">Source and corrections</a>.
        Do not submit personal or identifying information.
      </small>
    </footer>
  </body>
</html>
`;
}

function renderReferral(referral, fallbackUrl) {
  const {
    name,
    categories,
    phone,
    publicAddress,
    intakeInstructions,
    sourceUrl,
    lastHumanReviewDate,
    reviewedBy,
  } = referral;
  const source = escapeHtml(sourceUrl || fallbackUrl);

  const addressLine = publicAddress ? `\n  <p>${escapeHtml(publicAddress)}</p>` : "";
  const reviewLine = lastHumanReviewDate && reviewedBy
    ? `\n  <p class="human-review">
    <span aria-hidden="true">✓</span> Human reviewed
    <time datetime="${escapeHtml(lastHumanReviewDate)}">${escapeHtml(lastHumanReviewDate)}</time>
    by ${escapeHtml(reviewedBy)}
  </p>`
    : "";

  const links = [];
  if (phone) {
    const phoneUrl = `tel:${phone.replace(/[^0-9+]/g, "")}`;
    links.push(`<a class="call" href="${phoneUrl}">Call ${escapeHtml(phone)}</a>`);
  }
  links.push(`<a href="${source}">Official information / source</a>`);
  if (publicAddress) {
    const query = encodeURIComponent(publicAddress);
    const directionsUrl = `https://www.google.com/maps/search/?api=1&amp;query=${query}`;
    links.push(`<a href="${directionsUrl}">Directions</a>`);
  }

  return `<article>
  <h3>${escapeHtml(name)}</h3>
  <div class="tag">${escapeHtml(categories.join(" · "))}</div>
  <p>${escapeHtml(intakeInstructions)}</p>${addressLine}${reviewLine}
  <div class="actions">
${indentHtml(links.join("\n"), 4)}
  </div>
</article>`;
}

function renderHome() {
  const regionLinks = regions
    .map((region) => {
      const href = `${escapeHtml(region.slug)}/index.html`;
      const label = `${escapeHtml(region.name)}, ${escapeHtml(region.state)}`;
      return `<a class="region" href="${href}">${label}</a>`;
    })
    .join("\n");

  return renderPage(
    "Find practical help",
    `<p>
  Find food, a safe place to sleep, help escaping abuse, and other community services
  for yourself or someone else.
</p>
<h2>Choose your area</h2>
${regionLinks}
<h2>Helping someone?</h2>
<p>
  Ask what they need today. With permission, call the provider together.
  Confirm eligibility, opening hours and availability before arranging travel.
  Respect privacy and never promise a bed. If someone is fleeing abuse, use a safe
  device and do not contact the person they fear.
</p>
<p>Outside these regions? <a href="tel:211">Call 211</a> or visit <a href="https://www.211.org/">211.org</a>.</p>`,
  );
}

function renderAbout() {
  const template = fs.readFileSync(new URL("./site/about.html", import.meta.url), "utf8");
  // Share the motto and dedication with the printable guides.
  const content = template.trimEnd().replace(
    /{{(tagline|promise|motto|dedication)}}/g,
    (_, key) => escapeHtml(identity[key]),
  );
  return renderPage("About Cable Tow", content);
}

function renderRegion(region) {
  const referrals = [...region.items, ...sharedReferrals];
  const categories = [...new Set(referrals.flatMap((item) => item.categories))];

  const categoryLinks = categories
    .map(
      (category) => `<a href="#${category.toLowerCase()}">${escapeHtml(category)}</a>`,
    )
    .join("\n");

  const sections = categories
    .map((category) => {
      const cards = referrals
        .filter((item) => item.categories.includes(category))
        .map((item) => renderReferral(item, region.referral))
        .join("\n");

      return `<section id="${category.toLowerCase()}">
  <h2>${escapeHtml(category)}</h2>
${indentHtml(cards, 2)}
</section>`;
    })
    .join("\n");

  return renderPage(
    region.name,
    `<p>Choose a need. For tonight's shelter, call first: no listing guarantees a bed.</p>
<nav class="nav" aria-label="Needs">
${indentHtml(categoryLinks, 2)}
</nav>
<section class="print-guides" aria-labelledby="print-guides-title">
  <h2 id="print-guides-title">Printable guides</h2>
  <p>Open either PDF to print or save it. Both use US Letter paper (8½ × 11 inches).</p>
  <div class="actions">
    <a href="guide.pdf">Full-size guide (PDF)</a>
    <a href="pocket-guide.pdf">Pocket booklet (PDF)</a>
  </div>
  <p>
    For the pocket booklet, print at actual size, double-sided, flipping on the long edge.
    Cut across the middle, fold each strip in half, then nest the strips in page order.
  </p>
</section>
${sections}`,
    "../",
  );
}

const output = path.resolve("dist");
const pages = [
  ["index.html", renderHome()],
  ["about.html", renderAbout()],
  ...regions.map((region) => [`${region.slug}/index.html`, renderRegion(region)]),
];

for (const [filename, content] of pages) {
  const destination = path.join(output, filename);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, content);
}

fs.copyFileSync(
  new URL("./style.css", import.meta.url),
  path.join(output, "style.css"),
);

const guidesScript = fileURLToPath(new URL("./build-guides.py", import.meta.url));
const guides = spawnSync("python3", [guidesScript, output], {
  input: JSON.stringify({ reviewed, regions, sharedReferrals, identity }),
  stdio: ["pipe", "inherit", "inherit"],
});
if (guides.error || guides.status !== 0) {
  console.error(guides.error?.message ?? "Printable guide generation failed.");
  console.error("Install Python 3 and run python3 -m pip install -r requirements.txt.");
  process.exit(1);
}

console.log("Built static site and printable guides in dist/");
