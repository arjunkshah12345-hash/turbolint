#!/usr/bin/env node
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const binaryName = process.platform === "win32" ? "turbolint.exe" : "turbolint";
const bundledBinary = join(here, "native", binaryName);
const args = process.argv.slice(2);

function run(command, commandArgs, cwd) {
  const result = spawnSync(command, commandArgs, {
    cwd,
    stdio: "inherit",
    windowsHide: true,
  });

  if (result.error) {
    process.stderr.write(`${result.error.message}\n`);
    process.exit(1);
  }

  process.exit(result.status ?? 1);
}

if (existsSync(bundledBinary)) {
  run(bundledBinary, args, root);
}

const cargo = spawnSync("cargo", ["run", "--release", "--quiet", "--", ...args], {
  cwd: root,
  stdio: "inherit",
  windowsHide: true,
});

if (cargo.error) {
  process.stderr.write(
    "TurboLint was installed without a bundled native binary, and `cargo` is not available.\n" +
      "Install Rust or reinstall after the postinstall build completes.\n",
  );
  process.exit(1);
}

process.exit(cargo.status ?? 1);
