import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { writeFileSync, renameSync } from "node:fs";
const require = createRequire(import.meta.url);
function run(pkg, bin, args) {
  const file = resolve(dirname(require.resolve(pkg + "/package.json")), bin);
  execFileSync(process.execPath, [file, ...args], { stdio: "inherit" });
}
let result = "red";
try {
  const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
    .split("\0")
    .filter(Boolean);
  run("prettier", "bin/prettier.cjs", [
    "--check",
    "--ignore-unknown",
    "--",
    ...files,
  ]);
  run("eslint", "bin/eslint.js", [
    "--max-warnings=0",
    "--",
    ...files.filter((f) => /\.[cm]?[jt]sx?$/.test(f)),
  ]);
  run("next", "dist/bin/next", ["typegen"]);
  run("typescript", "bin/tsc", ["--noEmit"]);
  run("vitest", "vitest.mjs", ["run"]);
  result = "green";
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  const tmp = ".check-result-" + process.pid + ".tmp";
  writeFileSync(
    tmp,
    JSON.stringify({ result, time: new Date().toISOString() }),
  );
  renameSync(tmp, ".check-result.json");
}
