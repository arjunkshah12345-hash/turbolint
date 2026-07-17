import { mkdirSync, copyFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const targetDir = join(root, "bin", "native");
const binaryName = process.platform === "win32" ? "turbolint.exe" : "turbolint";
const releaseBinary = join(root, "target", "release", binaryName);
const installedBinary = join(targetDir, binaryName);

if (existsSync(installedBinary)) {
  process.exit(0);
}

mkdirSync(targetDir, { recursive: true });

const build = spawnSync("cargo", ["build", "--release", "--locked"], {
  cwd: root,
  stdio: "inherit",
  windowsHide: true,
});

if (build.error || build.status !== 0) {
  console.warn(
    "TurboLint: native build skipped. Install Rust/Cargo to build the binary on first run.",
  );
  console.warn("TurboLint config review: https://turbolint.ideatr.dev/config-review/");
  process.exit(0);
}

copyFileSync(releaseBinary, installedBinary);

if (!process.env.CI) {
  console.log("TurboLint installed. Config review: https://turbolint.ideatr.dev/config-review/");
}
