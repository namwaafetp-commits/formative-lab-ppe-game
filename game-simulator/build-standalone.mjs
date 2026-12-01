import { readFile, writeFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [html, css, content, scoring, engine, avatar, app, dataset] = await Promise.all([
  "index.html",
  "styles.css",
  "../exam-simulator/content.mjs",
  "../exam-simulator/scoring.mjs",
  "engine.mjs",
  "avatar.mjs",
  "app.mjs",
  "../exam-simulator-data.json"
].map(read));

const imageKinds = ["ppe", "ppe-donning", "lab", "specimens-v2", "devices", "media", "kit"];
const images = Object.fromEntries(await Promise.all(imageKinds.map(async kind => {
  const file = await readFile(new URL("../exam-simulator/assets/" + kind + ".webp", import.meta.url));
  return [kind, "data:image/webp;base64," + file.toString("base64")];
})));

const payload = JSON.stringify({ data: JSON.parse(dataset), images }).replaceAll("<", "\\u003c");

// Strip ES module import/export declarations so all modules concatenate cleanly into one inline <script type="module">.
const stripModules = text => text
  .replace(/^import[\s\S]*?from\s+["'][^"']+["'];?\n?/gm, "")
  .replace(/^export\s+/gm, "")
  .replace(/<\/script/gi, "<\\/script");

const bundledJs = [content, scoring, engine, avatar, app].map(stripModules).join("\n");

const output = html
  .replace('<link rel="stylesheet" href="./styles.css">', () => "<style>\n" + css + "\n</style>")
  .replace('<a class="ghost-link" href="../exam-simulator/index.html">โหมดเว็บปกติ ↗</a>',
    '<a class="ghost-link" href="../exam-simulator/standalone.html">โหมดเว็บปกติ ↗</a>')
  .replace('<script type="module" src="./app.mjs"></script>', () =>
    '<script id="game-bundle" type="application/json">' + payload + "</script>\n" +
    '<script type="module">\n' + bundledJs + "\n</script>"
  );

await writeFile(new URL("standalone.html", import.meta.url), output);
console.log("Built game-simulator/standalone.html (" + Math.round(output.length / 1024) + " KB)");
