import { spawn, spawnSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(fileURLToPath(import.meta.url), "../..");

if (existsSync(resolve(projectRoot, ".env"))) {
  process.loadEnvFile(resolve(projectRoot, ".env"));
}

const args = process.argv.slice(2);
const modeArgument = args.find((argument) => argument.startsWith("--mode="));
const mode = modeArgument?.slice("--mode=".length) || "browser";

if (!new Set(["browser", "mock"]).has(mode)) {
  console.error(`[dev] Unsupported mode: ${mode}. Use browser, or mock.`);
  process.exit(1);
}

const isWin32 = process.platform === "win32";

function ensureDependencies(directory) {
  const result = spawnSync("pnpm", ["install"], {
    cwd: resolve(projectRoot, directory),
    env: baseEnv,
    shell: isWin32,
    stdio: "inherit",
  });

  if (result.error) {
    console.error(
      `[dev] Failed to install dependencies in ${directory}: ${result.error.message}`,
    );
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error(`[dev] Dependency installation failed in ${directory}.`);
    process.exit(result.status ?? 1);
  }
}

// Ensure both development processes can resolve their local binaries.
ensureDependencies("src-webui");
ensureDependencies("src-electron");

const children = [];
let isShuttingDown = false;

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

let serverChild;
let serverPort;
if (mode !== "mock") {
  // The Rust server embeds this directory at compile time. The client dev
  // server serves the actual frontend during development, so an empty
  // directory is sufficient when no production build exists yet.
  mkdirSync(resolve(projectRoot, "./src-webui/dist"), { recursive: true });

  // Browser and Electron development both run the Rust server directly.
  serverChild = startServer();
  children.push(serverChild);

  try {
    serverPort = await waitForServerPort(serverChild);
  } catch (error) {
    console.error(`[dev] Failed to start server: ${error.message}`);
    shutdown(1);
  }
}

// Rsbuild reads MOCK_SERVER_PORT while its config is evaluated, so it
// must be started only after the server has reported its selected port.
const clientEnv = {
  ...baseEnv,
  ...(serverPort ? { MOCK_SERVER_PORT: String(serverPort) } : {}),
};
const clientChild = spawn("npm", ["run", "dev"], {
  cwd: resolve(projectRoot, "./src-webui"),
  env: clientEnv,
  shell: isWin32,
});
processStdio("client", clientChild);
children.push(clientChild);

if (mode === "browser") {
  console.log(
    `[dev] Browser mode. Open http://localhost:${clientPort} in your browser (API server: ${serverPort}).`,
  );
} else {
  console.log(
    `[dev] Mock mode. Open http://localhost:${clientPort} in your browser (API mock enabled).`,
  );
}

serverChild?.on("exit", shutdown);
clientChild.on("exit", shutdown);

function shutdown(code) {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;
  for (const child of children) {
    terminateProcessTree(child);
  }
  process.exit(code ?? 0);
}

function terminateProcessTree(child) {
  if (!child.pid || child.exitCode !== null || child.signalCode !== null) {
    return;
  }

  if (isWin32) {
    // npm and Electron processes are launched through cmd.exe on Windows. Killing only the
    // wrapper leaves Vite/Rsbuild running and keeps port 3000 occupied.
    spawnSync("taskkill", ["/pid", String(child.pid), "/t", "/f"], {
      stdio: "ignore",
    });
    return;
  }

  child.kill("SIGTERM");
}

function processStdio(name, child) {
  child.stdout.on("data", (data) => {
    process.stdout.write(`[${name}]`);
    process.stdout.write(data); // 直接写入原始数据
  });
  child.stderr.on("data", (data) => {
    process.stdout.write(`[${name}]`);
    process.stderr.write(data); // 直接写入原始数据
  });
  child.on("exit", (code, signal) => {
    const status = signal
      ? `signal ${signal}`
      : `code ${code ?? "unknown"}`;
    console.log(`[${name}] process exited with ${status}`);
  });
  child.on("error", (error) => {
    console.error(`[${name}] Failed`, error);
  });
  return child;
}

function startServer() {
  const child = spawn("cargo", ["run"], {
    cwd: resolve(projectRoot, "./src-server"),
    env: baseEnv,
    shell: isWin32,
  });
  processStdio("server", child);
  return child;
}


/**
 * TODO: 当使用动态端口时，从服务端日志中解析出端口号，确保客户端正确连接到服务端
 */
function waitForServerPort(child) {
  return new Promise((resolve, reject) => {
    let output = "";
    let settled = false;
    const timeout = setTimeout(() => {
      finish(new Error("timed out waiting for the Listening log"));
    }, 120_000);

    const onOutput = (data) => {
      output += data.toString();
      const match = output.match(
        /Listening on http:\/\/(?:127\.0\.0\.1|localhost|\[::1\]):(\d{1,5})/i,
      );
      if (!match) {
        // Keep enough trailing output to match a log line split across chunks.
        output = output.slice(-4096);
        return;
      }

      const port = Number.parseInt(match[1], 10);
      if (port > 0 && port <= 65535) {
        finish(null, port);
      }
    };
    const onExit = (code, signal) => {
      finish(
        new Error(
          `process exited before reporting its port (code=${code}, signal=${signal})`,
        ),
      );
    };
    const onError = (error) => finish(error);

    child.stdout.on("data", onOutput);
    child.stderr.on("data", onOutput);
    child.once("exit", onExit);
    child.once("error", onError);

    function finish(error, port) {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timeout);
      child.stdout.off("data", onOutput);
      child.stderr.off("data", onOutput);
      child.off("exit", onExit);
      child.off("error", onError);
      if (error) {
        reject(error);
      } else {
        resolve(port);
      }
    }
  });
}
