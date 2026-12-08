const { execSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const isWindows = process.platform === "win32";
const compilerDir = path.resolve(__dirname, "..", "..", "compiler");
const binDir = path.resolve(__dirname, "..", "bin");
const binaryName = isWindows ? "hexc.exe" : "hexc";
const make = isWindows ? "mingw32-make" : "make";

console.log(`[hexafold] Building the compiler with ${make} in ${compilerDir}`);
try {
  execSync(make, { cwd: compilerDir, stdio: "inherit" });
} catch (err) {
  console.error("[hexafold] Compiler build failed. Fix lexer.l / parser.y and run again.");
  process.exit(1);
}

fs.mkdirSync(binDir, { recursive: true });
const source = path.join(compilerDir, binaryName);
const target = path.join(binDir, binaryName);
fs.copyFileSync(source, target);
if (!isWindows) fs.chmodSync(target, 0o755);
console.log(`[hexafold] Copied ${binaryName} to ${target}`);
