// Dependency-free static generator (Node.js 20+).
import fs from 'node:fs';
import path from 'node:path';
const regionsDirectory = new URL('./regions/', import.meta.url);
const readRegionFile = filename => JSON.parse(fs.readFileSync(new URL(filename, regionsDirectory), 'utf8'));
const index = readRegionFile('index.json');
const data = {
 reviewed: index.reviewed,
 regions: index.regions.map(slug => ({ ...readRegionFile(`${slug}.json`), slug })),
 common: readRegionFile('shared.json'),
};
function render(data){
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const e=esc, files={};
 const tel=p=>"tel:"+p.replace(/[^0-9+]/g,"");
 const shell=(title,body,home)=>`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>${e(title)} | Cable Tow</title><link rel="stylesheet" href="${home?"":"../"}style.css"></head><body><header><a href="${home?"index.html":"../index.html"}">Cable Tow · Home</a><h1>${e(title)}</h1></header><main><aside class="emergency"><strong>Immediate danger or medical emergency? <a href="tel:911">Call 911</a>.</strong><div class="actions"><a href="tel:211">Community help: 211</a><a href="tel:988">Crisis: 988</a></div></aside>${body}</main><footer><p>Free community referral directory. No religious affiliation or membership required to use it. Cable Tow does not provide shelter or emergency response. Availability is not live. Call before traveling.</p><small>Source review: ${e(data.reviewed)}. Not confirmed by telephone. <a href="https://github.com/jamesbarros/cabletow.help">Source and corrections</a>. Do not submit personal or identifying information.</small></footer></body></html>`;
 const card = ({ name, categories, phone, publicAddress, intakeInstructions, sourceUrl }, referralUrl) => {
  const source = sourceUrl || referralUrl;
  return `<article><h3>${e(name)}</h3><div class="tag">${e(categories.join(" · "))}</div><p>${e(intakeInstructions)}</p>${publicAddress?`<p>${e(publicAddress)}</p>`:""}<div class="actions">${phone?`<a class="call" href="${tel(phone)}">Call ${e(phone)}</a>`:""}<a href="${e(source)}">Official information / source</a>${publicAddress?`<a href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(publicAddress)}">Directions</a>`:""}</div></article>`;
 };
 files["index.html"]=shell("Find practical help",`<p>Find food, a safe place to sleep, help escaping abuse, and other community services for yourself or someone else.</p><h2>Choose your area</h2>${data.regions.map(r=>`<a class="region" href="${e(r.slug)}/index.html">${e(r.name)}, ${e(r.state)}</a>`).join("")}<h2>Helping someone?</h2><p>Ask what they need today. With permission, call the provider together. Confirm eligibility, opening hours and availability before arranging travel. Respect privacy and never promise a bed. If someone is fleeing abuse, use a safe device and do not contact the person they fear.</p><p>Outside these regions? <a href="tel:211">Call 211</a> or visit <a href="https://www.211.org/">211.org</a>.</p>`,true);
 for (const region of data.regions) {
  const referrals = [...region.items, ...data.common];
  const categories = [...new Set(referrals.flatMap(item => item.categories))];
  const navigation = categories.map(category => `<a href="#${category.toLowerCase()}">${e(category)}</a>`).join("");
  const sections = categories.map(category => {
   const cards = referrals.filter(item => item.categories.includes(category))
    .map(item => card(item, region.referral)).join("");
   return `<section id="${category.toLowerCase()}"><h2>${e(category)}</h2>${cards}</section>`;
  }).join("");
  files[`${region.slug}/index.html`] = shell(region.name, `<p>Choose a need. For tonight's shelter, call first: no listing guarantees a bed.</p><nav class="nav" aria-label="Needs">${navigation}</nav>${sections}`, false);
 }
 return files;
}
const output=path.resolve('dist');
for(const [file,content] of Object.entries(render(data))){const dest=path.join(output,file);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,content);}
fs.copyFileSync(new URL('./style.css',import.meta.url),path.join(output,'style.css'));
console.log('Built static site in dist/');
