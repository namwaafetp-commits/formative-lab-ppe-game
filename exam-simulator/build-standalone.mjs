import { readFile, writeFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [html, css, content, scoring, app, dataset] = await Promise.all(
  ["index.html", "styles.css", "content.mjs", "scoring.mjs", "app.mjs", "../exam-simulator-data.json"].map(read)
);
const images = Object.fromEntries(await Promise.all(["ppe", "ppe-donning", "lab", "specimens-v2", "devices", "media", "kit"].map(async kind => {
  const file = await readFile(new URL("assets/" + kind + ".webp", import.meta.url));
  return [kind, "data:image/webp;base64," + file.toString("base64")];
})));
const payload = JSON.stringify({ data: JSON.parse(dataset), images }).replaceAll("<", "\\u003c");
const modules = [content, scoring, app].map(text => text
  .replace(/^import .* from ".+";\n/gm, "")
  .replace(/^export /gm, "")
  .replace(/<\/script/gi, "<\\/script")
).join("\n");

const output = html
  .replace('<link rel="stylesheet" href="./styles.css">', () => "<style>\n" + css + "\n</style>")
  .replace('<script type="module" src="./app.mjs"></script>', () =>
    '<script id="simulator-bundle" type="application/json">' + payload + "</script>\n" +
    '<script type="module">\n' + modules + "\n</script>"
  );

await writeFile(new URL("standalone.html", import.meta.url), output);
