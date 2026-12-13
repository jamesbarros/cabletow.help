import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const regions = JSON.parse(read("../regions/index.json")).regions;
const subdomains = JSON.parse(read("./region-subdomains.json"));
const aliases = {};

// Check the editable mapping before rendering the same template Terraform uses.
assert.deepEqual(Object.keys(subdomains).sort(), [...regions].sort(),
  "Every published region needs an entry in infra/region-subdomains.json");
for (const [region, names] of Object.entries(subdomains)) {
  assert.ok(Array.isArray(names), `${region}: aliases must be a JSON array`);
  for (const name of [region, ...names]) {
    assert.match(name, /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/,
      `${region}: ${name} must be a lowercase DNS label`);
    assert.ok(!Object.hasOwn(aliases, name), `${name}: duplicate regional alias`);
    aliases[name] = region;
  }
}

const code = read("./regional-redirect.js.tftpl")
  .replace("${domain}", "cabletow.help")
  .replace("${aliases}", JSON.stringify(aliases));
const context = vm.createContext({});
vm.runInContext(code, context);

function request(host, uri = "/", querystring = {}, method = "GET") {
  return { method, uri, querystring, headers: { host: { value: host } } };
}

function redirect(host, uri, querystring, method) {
  const response = context.handler({ request: request(host, uri, querystring, method) });
  assert.equal(response.statusCode, 301);
  assert.equal(response.headers["cache-control"].value, "public, max-age=300");
  return response.headers.location.value;
}

test("every city alias and region slug goes to the correct regional page", () => {
  for (const [alias, region] of Object.entries(aliases)) {
    for (const path of ["/", "/index.html"]) {
      assert.equal(redirect(`${alias}.cabletow.help`, path),
        `https://cabletow.help/${region}/index.html`, `${alias}${path}`);
    }
  }
});

test("shared pages, existing regional paths and PDF paths stay canonical", () => {
  for (const path of ["/about.html", "/style.css", "/east-ventura/index.html",
    "/east-ventura/guide.pdf", "/east-ventura/pocket-guide.pdf"]) {
    assert.equal(redirect("moorpark.cabletow.help", path), `https://cabletow.help${path}`);
  }
});

test("apex, distribution and unrelated hostnames pass through without a loop", () => {
  for (const host of ["cabletow.help", "example.cloudfront.net",
    "sf.cabletow.help.example.org"]) {
    const original = request(host, "/san-francisco/index.html");
    assert.equal(context.handler({ request: original }), original);
  }
});

test("unknown subdomains and inherited object property names go to the chooser", () => {
  for (const alias of ["unknown", "constructor", "tostring", "a.b"]) {
    assert.equal(redirect(`${alias}.cabletow.help`, "/anything"),
      "https://cabletow.help/index.html");
  }
});

test("redirects accept uppercase hosts and HEAD requests", () => {
  assert.equal(redirect("SF.CABLETOW.HELP", "/", {}, "HEAD"),
    "https://cabletow.help/san-francisco/index.html");
});

test("encoded query parameters and duplicate values survive the redirect", () => {
  assert.equal(redirect("boise.cabletow.help", "/", {
    language: { value: "es" },
    "a%20b": { value: "%2F%26%3D" },
    tag: { value: "first", multiValue: [{ value: "first" }, { value: "second" }] },
    empty: { value: "" }
  }), "https://cabletow.help/boise/index.html?language=es&a%20b=%2F%26%3D&tag=first&tag=second&empty=");
});

test("rendered function fits the CloudFront Functions 10 KB code limit", () => {
  assert.ok(Buffer.byteLength(code) <= 10 * 1024,
    "Regional redirect exceeds 10 KB; review the alias list before deploying");
});
