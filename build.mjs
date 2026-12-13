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

const siteDirectory = new URL("./site/", import.meta.url);
const identity = JSON.parse(fs.readFileSync(new URL("identity.json", siteDirectory), "utf8"));
const stateNames = JSON.parse(fs.readFileSync(new URL("state-names.json", siteDirectory), "utf8"));
const needs = JSON.parse(fs.readFileSync(new URL("needs.json", siteDirectory), "utf8"));
const templates = new Map();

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

function renderTemplate(filename, values = {}, block) {
  if (!templates.has(filename)) {
    const html = fs.readFileSync(new URL(filename, siteDirectory), "utf8");
    const blocks = new Map(
      [...html.matchAll(/<template\s+id="([\w-]+)"\s*>([\s\S]*?)<\/template>/g)]
        .map(([, name, content]) => [name, content.trim()]),
    );
    templates.set(filename, { html: html.trimEnd(), blocks });
  }

  const template = templates.get(filename);
  const html = block ? template.blocks.get(block) : template.html;
  if (html === undefined) {
    throw new Error(`Missing template block "${block}" in site/${filename}.`);
  }

  // Triple braces insert already-rendered blocks. Escape plain data by default.
  return html.replace(/{{{\s*(\w+)\s*}}}|{{\s*(\w+)\s*}}/g, (_, blockKey, textKey) => {
    const key = blockKey ?? textKey;
    if (!Object.hasOwn(values, key)) {
      throw new Error(`Unknown template field "${key}" in site/${filename}.`);
    }
    return blockKey ? values[key] : escapeHtml(values[key]);
  });
}

function renderPage(title, content, rootPath = "") {
  const header = renderTemplate("header.html", { pageTitle: title, rootPath });
  const footer = renderTemplate("footer.html", { rootPath, reviewed });

  return renderTemplate("page.html", {
    pageTitle: title,
    rootPath,
    header: indentHtml(header, 4),
    content: indentHtml(content, 6),
    footer: indentHtml(footer, 4),
  }) + "\n";
}

function renderReferral(referral, fallbackUrl, first = false) {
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
  const template = "referral.html";

  const address = publicAddress
    ? renderTemplate(template, { publicAddress }, "address")
    : "";
  const review = lastHumanReviewDate && reviewedBy
    ? renderTemplate(template, { lastHumanReviewDate, reviewedBy }, "review")
    : "";

  const links = [];
  if (phone) {
    const phoneUrl = `tel:${phone.replace(/[^0-9+]/g, "")}`;
    links.push(renderTemplate(template, { phoneUrl, phone }, "call"));
  }
  const source = sourceUrl || fallbackUrl;
  links.push(renderTemplate(template, { source }, "source"));
  if (publicAddress) {
    const query = encodeURIComponent(publicAddress);
    links.push(renderTemplate(template, { query }, "directions"));
  }

  return renderTemplate(template, {
    name,
    categories: categories.join(" · "),
    intakeInstructions,
    addressLine: address ? "\n" + indentHtml(address, 2) : "",
    reviewLine: review ? "\n" + indentHtml(review, 2) : "",
    links: indentHtml(links.join("\n"), 4),
    priority: first ? renderTemplate(template, {}, "priority") : "",
  }, "card");
}

function renderHome() {
  const template = "home.html";
  const regionsByState = new Map();
  for (const region of regions) {
    if (!regionsByState.has(region.state)) {
      regionsByState.set(region.state, []);
    }
    regionsByState.get(region.state).push(region);
  }

  const alphabet = new Intl.Collator("en-US");
  const states = [...regionsByState].map(([code, guides]) => ({
    id: `state-${code.toLowerCase()}`,
    name: stateNames[code] ?? code,
    guides: guides.sort((left, right) => alphabet.compare(left.name, right.name)),
  }));
  states.sort((left, right) => alphabet.compare(left.name, right.name));

  const stateLinks = [];
  const stateSections = [];
  for (const { id, name, guides } of states) {
    const regionLinks = guides
      .map((guide) => renderTemplate(template, { slug: guide.slug, name: guide.name }, "region-link"))
      .join("\n");
    stateLinks.push(renderTemplate(template, { id, name }, "state-link"));
    stateSections.push(renderTemplate(template, {
      id,
      name,
      regionLinks: indentHtml(regionLinks, 2),
    }, "state-section"));
  }

  return renderPage(
    renderTemplate(template, {}, "title"),
    renderTemplate(template, {
      stateLinks: indentHtml(stateLinks.join("\n"), 2),
      stateSections: stateSections.join("\n"),
    }, "body"),
  );
}

function renderAbout() {
  const template = "about.html";
  return renderPage(
    renderTemplate(template, {}, "title"),
    renderTemplate(template, identity, "body"),
  );
}

function renderRegion(region) {
  const template = "region.html";
  const referrals = [...region.items, ...sharedReferrals];
  const present = new Set(referrals.flatMap((item) => item.categories));
  const categories = [...new Set([...Object.keys(needs), ...present])].filter((category) => present.has(category));

  const categoryLinks = [];
  const sections = [];
  for (const category of categories) {
    const id = category.toLowerCase();
    const label = needs[category] ?? category;
    const cards = referrals
      .filter((item) => item.categories.includes(category))
      .map((item, index) => renderReferral(item, region.referral, index === 0))
      .join("\n");

    categoryLinks.push(renderTemplate(template, { id, label }, "category-link"));
    sections.push(renderTemplate(template, { id, label, cards: indentHtml(cards, 2) }, "category"));
  }

  const content = renderTemplate(template, {
    localGuides: (region.guides ?? []).map((guide) => renderTemplate(template, guide, "local-guide")).join("\n"),
    coordinators: region.items.filter((item) => item.coordinator)
      .map((item) => renderReferral(item, region.referral)).join("\n"),
    categoryLinks: indentHtml(categoryLinks.join("\n"), 2),
    sections: sections.join("\n"),
  }, "body");
  return renderPage(region.name, content, "../");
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
