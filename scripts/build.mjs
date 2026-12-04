import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const run = (name, args, options) => {
  const result = spawnSync(name, args, {
    ...options,
    shell: process.platform === "win32",
    stdio: "inherit",
  });

  if (result.error) {
    console.error(`Failed to run ${name}:`, result.error.message);
    process.exit(1);
  }

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
};

const projectRoot = resolve(fileURLToPath(import.meta.url), "../..");
if (existsSync(resolve(projectRoot, ".env"))) {
  process.loadEnvFile(resolve(projectRoot, ".env"));
}

// 确保安装依赖
run("pnpm", ["i"], {
  cwd: resolve(projectRoot, "./src-webui"),
  env,
});

// 构建Web前端
run("npm", ["run", "build"], {
  cwd: resolve(projectRoot, "./src-webui"),
  env,
});

// Build the embedded Rust server used by Electron.
//TODO: 构建后端工程
