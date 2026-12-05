import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(fileURLToPath(import.meta.url), "../..");
const serverDir = resolve(projectRoot, "src-server");
const clientDir = resolve(projectRoot, "src-webui");
const rsbuildCli = resolve(clientDir, "node_modules/@rsbuild/core/bin/rsbuild.js");
const outputDir = resolve(projectRoot, "dist/server");

if (Number(process.versions.node.split(".")[0]) < 24) {
  console.error("[build] Node.js 24 or newer is required.");
  process.exit(1);
}

run(process.execPath, [rsbuildCli, "build"], { cwd: clientDir });
mkdirSync(outputDir, { recursive: true });

const platformNames = { win32: "windows", darwin: "darwin", linux: "linux" };
const architectureNames = { x64: "amd64", arm64: "arm64", arm: "arm", ia32: "386" };
const hostOS = platformNames[process.platform] || process.platform;
const hostArch = architectureNames[process.arch] || process.arch;
const targets = new Map([
  ["linux/amd64", { goos: "linux", goarch: "amd64" }],
  [`${hostOS}/${hostArch}`, { goos: hostOS, goarch: hostArch }],
]);

for (const { goos, goarch } of targets.values()) {
  const extension = goos === "windows" ? ".exe" : "";
  const executableName = `mock-server-${goos}-${goarch}${extension}`;
  run("go", ["build", "-trimpath", "-ldflags=-s", "-o", resolve(outputDir, executableName), "./cmd/mock-server"], {
    cwd: serverDir,
    env: {
      ...process.env,
      CGO_ENABLED: "0",
      GOOS: goos,
      GOARCH: goarch,
    },
  });

  console.log(`[build] Created dist/server/${executableName}.`);
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: projectRoot,
    env: process.env,
    shell: false,
    stdio: "inherit",
    ...options,
  });

  if (result.error) {
    console.error(`[build] Failed to run ${command}: ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}
