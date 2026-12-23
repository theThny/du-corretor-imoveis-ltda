"use strict";
const { readdirSync } = require("node:fs");
const { spawnSync } = require("node:child_process");
const files = ["server.cjs", ...["assets", "tests", "scripts"].flatMap(dir =>
  readdirSync(dir).filter(name => /\.(?:js|cjs)$/.test(name)).map(name => dir + "/" + name))];
for (const file of files) {
  const check = spawnSync(process.execPath, ["--check", file], { stdio: "inherit" });
  if (check.status !== 0) process.exit(1);
}
console.log(files.length + " arquivos JavaScript verificados.");
