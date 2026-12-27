// Checks the repository against the rules rcicapp.ca applies when it reads it
// (lib/blog/content.ts there). The site drops a wrong entry silently, so a
// mistake has to be caught here.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";

const errors = [];
const bad = (where, what) => errors.push(`${where}: ${what}`);
const NAME = "[a-z0-9]+(?:-[a-z0-9]+)*";
const SLUG = new RegExp(`^${NAME}$`);
const IMAGE = new RegExp(`^${NAME}\\.(png|jpg|webp)$`);
const KEYS = new Set(["slug", "category", "publishAt", "updatedAt", "images", "cover", "en", "fr"]);

function text(where, value, max) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max || /[\u0000-\u001f\u007f]/.test(value)) {
    bad(where, `needs 1 to ${max} characters`);
  } else if (/[\u2013\u2014]/.test(value)) bad(where, "has an em or en dash");
}
function instant(where, value) {
  const ok = typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value) &&
    !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().replace(".000Z", "Z") === value;
  if (!ok) bad(where, "is not a UTC time like 2026-12-28T13:00:00Z");
}
function imageType(bytes) {
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "jpg";
  if (bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WEBP") return "webp";
  return null;
}

const { articles } = JSON.parse(readFileSync("index.json", "utf8"));
const seen = new Set();
for (const a of articles) {
  const at = a.slug ?? "(no slug)";
  if (!SLUG.test(a.slug ?? "") || a.slug.length > 80 || a.slug === "fr" || a.slug === "image") {
    bad(at, "is not a valid slug");
    continue;
  }
  if (seen.has(a.slug)) bad(at, "is listed twice");
  seen.add(a.slug);
  for (const key of Object.keys(a)) if (!KEYS.has(key)) bad(at, `unknown field "${key}"`);
  if (a.category !== "practice" && a.category !== "product") bad(at, "category must be practice or product");
  instant(`${at} publishAt`, a.publishAt);
  if (a.updatedAt !== undefined) instant(`${at} updatedAt`, a.updatedAt);

  const images = a.images ?? [];
  if (!Array.isArray(images) || images.length > 20) bad(at, "images must be a list of at most 20");
  else for (const file of images) {
    const path = `articles/${a.slug}/images/${file}`;
    if (!IMAGE.test(file)) bad(at, `image name "${file}"`);
    else if (!existsSync(path)) bad(at, `${path} is missing`);
    else {
      if (statSync(path).size > 1024 * 1024) bad(path, "is over 1 MB");
      if (imageType(readFileSync(path)) !== file.split(".").pop()) bad(path, "is not the type its name says");
    }
  }
  // Al, 27 December 2026: every article has a heading image. It is also the
  // picture LinkedIn, WhatsApp and others show, which want a wide one.
  if (a.cover === undefined) bad(at, "needs a cover image");
  else {
    if (!images.includes(a.cover?.file)) bad(at, "the cover is not in images");
    const path = `articles/${a.slug}/images/${a.cover?.file}`;
    if (!/\.png$/.test(a.cover?.file ?? "")) bad(at, "the cover must be a PNG");
    else if (existsSync(path)) {
      const bytes = readFileSync(path);
      if (imageType(bytes) === "png" && (bytes.readUInt32BE(16) !== 1600 || bytes.readUInt32BE(20) !== 900)) bad(path, "a cover is 1600 by 900");
    }
    text(`${at} cover.altEn`, a.cover?.altEn, 300);
    if (a.fr) text(`${at} cover.altFr`, a.cover?.altFr, 300);
  }
  for (const lang of ["en", "fr"]) {
    if (lang === "fr" && a.fr === undefined) continue;
    text(`${at} ${lang}.title`, a[lang]?.title, 140);
    text(`${at} ${lang}.description`, a[lang]?.description, 300);
    const path = `articles/${a.slug}/${lang}.md`;
    if (!existsSync(path)) {
      bad(at, `${path} is missing`);
      continue;
    }
    const body = readFileSync(path, "utf8");
    if (Buffer.byteLength(body) > 200 * 1024) bad(path, "is over 200 KB");
    if (/[\u2013\u2014]/.test(body)) bad(path, "has an em or en dash");
    if (/<[a-z!/]/i.test(body)) bad(path, "has raw HTML, which the site drops");
    if (/^# /m.test(body)) bad(path, "has a level 1 heading: the title is the page's own");
    for (const [, image, target] of body.matchAll(/(!?)\[[^\]]*\]\(\s*<?([^)\s>]+)/g)) {
      if (image) {
        if (!target.startsWith("images/") || !images.includes(target.slice(7))) bad(path, `image ${target} is not in images`);
      } else if (!/^(https:\/\/|mailto:|\/(?![/\\]))/.test(target) || /^(https:\/\/([^/]*\.)?rcicapp\.ca)?\/api(\/|$)/i.test(target) || /^https?:\/\/([^/]*\.)?(rcicapp\.com|rcic-app\.ca|app\.investatech\.com)(:|\/|$)/i.test(target)) {
        bad(path, `link ${target} is not allowed`);
      }
    }
  }
}
if (existsSync("articles")) {
  for (const dir of readdirSync("articles")) if (!seen.has(dir)) bad(`articles/${dir}`, "is not in index.json");
}

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log(`OK: ${articles.length} articles`);
