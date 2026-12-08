const fs = require("node:fs");
const path = require("node:path");

const source = path.resolve(__dirname, "..", "node_modules", "monaco-editor");
const from = path.join(source, "min", "vs");
const to = path.resolve(__dirname, "..", "public", "monaco", "vs");
const version = JSON.parse(fs.readFileSync(path.join(source, "package.json"), "utf8")).version;
const stamp = path.join(to, ".version");

if (fs.existsSync(stamp) && fs.readFileSync(stamp, "utf8") === version) {
  process.exit(0);
}
fs.rmSync(to, { recursive: true, force: true });
fs.mkdirSync(to, { recursive: true });
fs.cpSync(from, to, { recursive: true });
fs.writeFileSync(stamp, version);
console.log(`[hexafold] Copied monaco-editor ${version} to public/monaco/vs`);
