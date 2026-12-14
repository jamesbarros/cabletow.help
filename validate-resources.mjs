// Validate referral files without network requests or external dependencies.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const regionsDirectory = fileURLToPath(new URL("./regions/", import.meta.url));
const regionFile = (filename) => `regions/${filename}`;
const reservedSlugs = new Set(["index", "shared"]);
const indexFields = {
  reviewed: "text",
  regions: "array",
};
const regionFields = {
  name: "text",
  state: "text",
  referral: "text",
  items: "array",
  guides: "?array",
  startingPoints: "?object",
};
const referralFields = {
  name: "text",
  categories: "array",
  phone: "string",
  publicAddress: "string",
  intakeInstructions: "text",
  sourceUrl: "string",
  lastHumanReviewDate: "string",
  reviewedBy: "string",
  coordinator: "?boolean",
  pocket: "?boolean",
  generalReferral: "?boolean",
  hours: "?text",
  eligibility: "?text",
  scope: "?text",
  instructionsByNeed: "?object",
};

const errors = [];
const categorySpellings = new Map();
const today = new Date().toISOString().slice(0, 10);

function report(location, message) {
  errors.push({ ...location, message });
}

function readJson(filename) {
  const location = { file: regionFile(filename) };
  try {
    const contents = fs.readFileSync(path.join(regionsDirectory, filename), "utf8");
    return { value: JSON.parse(contents) };
  } catch (error) {
    if (error instanceof SyntaxError) {
      report(location, `Invalid JSON. ${error.message}`);
    } else if (error.code === "ENOENT") {
      report(location, "File is missing. Check the filename and regions/index.json.");
    } else {
      report(location, `Could not read the file (${error.code || "unknown error"}).`);
    }
    return null;
  }
}

function checkFields(value, schema, location) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    report(location, "Expected a JSON object with named fields.");
    return false;
  }

  for (const key of Object.keys(value)) {
    if (!Object.hasOwn(schema, key)) {
      report(
        location,
        `Unknown field "${key}". Valid fields are ${Object.keys(schema).join(", ")}.`,
      );
    }
  }

  for (const [key, definition] of Object.entries(schema)) {
    const optional = definition.startsWith("?");
    const type = definition.replace(/^\?/, "");
    const field = { ...location, field: key };
    if (!Object.hasOwn(value, key)) {
      if (optional) continue;
      report(field, "Required field is missing.");
      continue;
    }
    if (!matchesFieldType(value[key], type)) {
      const messages = {
        array: "Use a JSON array.",
        object: "Use a JSON object with named fields.",
        boolean: "Use true or false without quotes.",
      };
      const message = messages[type] ?? (key === "phone"
        ? 'Put the phone number in quotes, for example "211".' : "Use a quoted string.");
      report(field, message);
    } else if (type === "text" && !value[key].trim()) {
      report(field, "Enter a nonempty value.");
    }
  }
  return true;
}

function matchesFieldType(value, type) {
  if (type === "array") return Array.isArray(value);
  if (type === "object") return value !== null && typeof value === "object" && !Array.isArray(value);
  if (type === "boolean") return typeof value === "boolean";
  return typeof value === "string";
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validateHumanReview(item, location) {
  const { lastHumanReviewDate, reviewedBy } = item;
  if (typeof lastHumanReviewDate !== "string" || typeof reviewedBy !== "string") return;

  const dateField = { ...location, field: "lastHumanReviewDate" };
  const reviewerField = { ...location, field: "reviewedBy" };
  if (lastHumanReviewDate && !validDate(lastHumanReviewDate)) {
    report(dateField, 'Use a real date in YYYY-MM-DD format, or "" for an unreviewed entry.');
  } else if (lastHumanReviewDate > today) {
    report(dateField, "The review date cannot be in the future.");
  } else if (!lastHumanReviewDate && reviewedBy.trim()) {
    report(dateField, "Enter the date this reviewer checked the listing.");
  }

  if (reviewedBy !== reviewedBy.trim() || /[\r\n\t]/.test(reviewedBy)) {
    report(reviewerField, "Use a public display name on one line without leading or trailing whitespace.");
  } else if (lastHumanReviewDate && !reviewedBy) {
    report(reviewerField, "Enter the reviewer's public display name or handle.");
  }
}

function validateUrl(value, location, allowEmpty = false) {
  if (typeof value !== "string" || (allowEmpty && value === "")) return;
  if (/^https?:\/\/[^\s]+$/i.test(value) && URL.canParse(value)) {
    const url = new URL(value);
    if (!url.username && !url.password) return;
  }
  report(
    location,
    "Enter a full http:// or https:// URL without credentials or spaces.",
  );
}

function validateIndex(index, location) {
  const slugs = new Set();
  if (!checkFields(index, indexFields, location)) return slugs;

  if (typeof index.reviewed === "string" && !validDate(index.reviewed)) {
    report({ ...location, field: "reviewed" }, "Use a real date in YYYY-MM-DD format.");
  }

  if (Array.isArray(index.regions)) {
    if (index.regions.length === 0) {
      report({ ...location, field: "regions" }, "List at least one region.");
    }
    for (const [position, slug] of index.regions.entries()) {
      const field = { ...location, field: `regions[${position + 1}]` };
      if (
        typeof slug !== "string" ||
        !/^[a-z]+(?:-[a-z]+)*$/.test(slug) ||
        reservedSlugs.has(slug)
      ) {
        report(
          field,
          'Use a region slug like "antelope-valley". "index" and "shared" are reserved.',
        );
      } else if (slugs.has(slug)) {
        report(field, `The slug "${slug}" is already listed.`);
      } else {
        slugs.add(slug);
      }
    }
  }
  return slugs;
}

function validateCategories(categories, location) {
  if (!Array.isArray(categories)) return;
  if (categories.length === 0) {
    report(location, 'Add at least one category, such as "Food".');
    return;
  }

  const seen = new Set();
  for (const [index, category] of categories.entries()) {
    const field = { ...location, field: `categories[${index + 1}]` };
    if (typeof category !== "string" || !/^[a-z]+(?:-[a-z]+)*$/i.test(category)) {
      report(
        field,
        'Use one word or a hyphenated label, such as "Food" or "Legal-Aid".',
      );
      continue;
    }

    const key = category.toLowerCase();
    if (seen.has(key)) {
      report(field, `Remove the repeated category "${category}".`);
    } else if (categorySpellings.has(key) && categorySpellings.get(key) !== category) {
      report(field, `Use the existing spelling "${categorySpellings.get(key)}".`);
    } else {
      categorySpellings.set(key, category);
    }
    seen.add(key);
  }
}

function validateReferrals(items, file) {
  if (!Array.isArray(items)) return;

  for (const [index, item] of items.entries()) {
    const name =
      typeof item?.name === "string" && item.name.trim() ? ` ("${item.name}")` : "";
    const location = { file, entry: `Referral ${index + 1}${name}` };
    if (!checkFields(item, referralFields, location)) continue;

    validateCategories(item.categories, { ...location, field: "categories" });
    validateUrl(item.sourceUrl, { ...location, field: "sourceUrl" }, true);
    validateHumanReview(item, location);
    if (item.instructionsByNeed && typeof item.instructionsByNeed === "object" && !Array.isArray(item.instructionsByNeed)) {
      for (const [category, instructions] of Object.entries(item.instructionsByNeed)) {
        const field = { ...location, field: `instructionsByNeed.${category}` };
        if (!item.categories?.includes?.(category)) {
          report(field, "Use a category listed in this referral's categories array.");
        }
        if (typeof instructions !== "string" || !instructions.trim()) {
          report(field, "Enter nonempty instructions for this need as a quoted string.");
        }
      }
    }

    if (typeof item.phone === "string" && item.phone !== "") {
      const dialable = item.phone.replace(/[(). -]/g, "");
      if (!/^\d{3}$|^(?:\+?1)?\d{10}$/.test(dialable)) {
        report(
          { ...location, field: "phone" },
          'Use a three-digit service number, a ten-digit US number (optionally with +1), or "" if unconfirmed. Put extensions in intakeInstructions.',
        );
      }
    }
  }
}

function reportUnlistedRegions(slugs) {
  for (const filename of fs.readdirSync(regionsDirectory)) {
    if (!filename.endsWith(".json")) continue;
    const slug = path.basename(filename, ".json");
    if (!slugs.has(slug) && !reservedSlugs.has(slug)) {
      report(
        { file: regionFile(filename) },
        `List "${slug}" in regions/index.json so the site includes it.`,
      );
    }
  }
}

function validateRegion(slug) {
  const filename = `${slug}.json`;
  const location = { file: regionFile(filename) };
  const result = readJson(filename);
  if (!result || !checkFields(result.value, regionFields, location)) return;

  const { state, referral, items } = result.value;
  if (typeof state === "string" && !/^[A-Z]{2}$/.test(state)) {
    report(
      { ...location, field: "state" },
      'Use a two-letter uppercase state code, such as "CA".',
    );
  }
  validateUrl(referral, { ...location, field: "referral" });
  validateReferrals(items, location.file);
  const startingPoints = result.value.startingPoints;
  if (startingPoints && typeof startingPoints === "object" && !Array.isArray(startingPoints)) {
    const referrals = [...(Array.isArray(items) ? items : []), ...(Array.isArray(shared?.value) ? shared.value : [])];
    for (const [category, name] of Object.entries(startingPoints)) {
      const matches = referrals.filter((item) => item.name === name);
      if (typeof name !== "string" || matches.length !== 1 ||
          !matches[0].categories?.includes?.(category) || matches[0].generalReferral) {
        report({ ...location, field: `startingPoints.${category}` },
          "Use the exact name of one local or shared service with this category. General referral lines belong in the start panel.");
      }
    }
  }
  for (const [index, guide] of (Array.isArray(result.value.guides) ? result.value.guides : []).entries()) {
    const entry = { ...location, entry: `Local guide ${index + 1}` };
    if (checkFields(guide, { name: "text", publisher: "text", url: "text" }, entry)) {
      validateUrl(guide.url, { ...entry, field: "url" });
    }
  }
}

function escapeAnnotation(value) {
  return value.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
}

const indexFile = readJson("index.json");
const slugs = indexFile
  ? validateIndex(indexFile.value, { file: regionFile("index.json") })
  : new Set();

const shared = readJson("shared.json");
if (shared) {
  const file = regionFile("shared.json");
  if (Array.isArray(shared.value)) {
    validateReferrals(shared.value, file);
  } else {
    report({ file }, "Expected an array of shared referrals.");
  }
}

// A malformed index can make existing region files look unlisted.
const indexedRegions = indexFile?.value?.regions;
if (slugs.size > 0 && slugs.size === indexedRegions?.length) {
  reportUnlistedRegions(slugs);
}

for (const slug of slugs) {
  validateRegion(slug);
}

if (errors.length > 0) {
  for (const { file, entry, field, message } of errors) {
    const detail = [entry, field, message].filter(Boolean).join(" · ");
    if (process.env.GITHUB_ACTIONS === "true") {
      const escapedFile = escapeAnnotation(file)
        .replaceAll(":", "%3A")
        .replaceAll(",", "%2C");
      console.error(`::error file=${escapedFile}::${escapeAnnotation(detail)}`);
    } else {
      console.error(`${file}: ${detail}`);
    }
  }
  console.error(`Referral validation found ${errors.length} issue(s).`);
  process.exitCode = 1;
} else {
  console.log(
    `Referral data is valid for ${slugs.size} region(s) and the shared list.`,
  );
}
