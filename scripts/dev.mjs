import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(fileURLToPath(import.meta.url), "../..");
const isWin32 = process.platform === "win32";

if (existsSync(resolve(projectRoot, ".env"))) {
	process.loadEnvFile(resolve(projectRoot, ".env"));
}

if (Number(process.versions.node.split(".")[0]) < 24) {
	console.error("[dev] Node.js 24 or newer is required.");
	process.exit(1);
}

const serverPort = readPort("MOCK_SERVER_PORT", 9080);
const clientPort = readPort("MOCK_SERVER_DEV_CLIENT_PORT", 9070);
const clientDirectory = resolve(projectRoot, "src-webui");
const rsbuildCli = resolve(
	clientDirectory,
	"node_modules/@rsbuild/core/bin/rsbuild.js",
);
const serverExecutable = resolve(
	projectRoot,
	"dist/dev",
	isWin32 ? "mock-server.exe" : "mock-server",
);

if (!existsSync(rsbuildCli)) {
	console.error(
		"[dev] Frontend dependencies are missing. Run: pnpm --dir src-webui install",
	);
	process.exit(1);
}

mkdirSync(resolve(projectRoot, "dist/dev"), { recursive: true });
const serverBuild = spawnSync(
	"go",
	["build", "-o", serverExecutable, "./cmd/mock-server"],
	{
		cwd: resolve(projectRoot, "src-server"),
		env: { ...process.env, CGO_ENABLED: "0" },
		stdio: "inherit",
	},
);
if (serverBuild.error || serverBuild.status !== 0) {
	console.error(
		`[dev] Failed to build Gin server${serverBuild.error ? `: ${serverBuild.error.message}` : "."}`,
	);
	process.exit(serverBuild.status ?? 1);
}

const children = [];
let isShuttingDown = false;

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

const serverChild = spawn(serverExecutable, [], {
	cwd: projectRoot,
	env: { ...process.env, MOCK_SERVER_PORT: String(serverPort) },
	detached: isWin32,
});
children.push(serverChild);
processStdio("server", serverChild);

const clientChild = spawn(process.execPath, [rsbuildCli, "dev"], {
	cwd: clientDirectory,
	env: { ...process.env, MOCK_SERVER_PORT: String(serverPort) },
	detached: isWin32,
});
children.push(clientChild);
processStdio("client", clientChild);

console.log(
	`[dev] Open http://127.0.0.1:${clientPort} (Gin API: http://127.0.0.1:${serverPort}).`,
);

serverChild.on("exit", (code) => shutdown(code ?? 1));
clientChild.on("exit", (code) => shutdown(code ?? 1));
serverChild.on("error", (error) => {
	console.error(`[server] Failed to start: ${error.message}`);
	shutdown(1);
});
clientChild.on("error", (error) => {
	console.error(`[client] Failed to start: ${error.message}`);
	shutdown(1);
});

function shutdown(code) {
	if (isShuttingDown) return;
	isShuttingDown = true;
	for (const child of children) terminateProcessTree(child);
	process.exit(code);
}

function terminateProcessTree(child) {
	if (!child.pid) return;
	if (isWin32) {
		spawnSync("taskkill", ["/pid", String(child.pid), "/t", "/f"], {
			stdio: "ignore",
		});
	} else if (child.exitCode === null && child.signalCode === null) {
		child.kill("SIGTERM");
	}
}

function processStdio(name, child) {
	child.stdout?.on("data", createLinePrefixer(name, process.stdout));
	child.stderr?.on("data", createLinePrefixer(name, process.stderr));
}

// Prefixes every line, since a single chunk can contain multiple lines or a
// line that continues the previous chunk.
function createLinePrefixer(name, stream) {
	let atLineStart = true;
	return (data) => {
		const text = data.toString();
		const lines = text.split(/(\r?\n)/);
		let output = "";
		for (const part of lines) {
			if (part === "") continue;
			if (part === "\n" || part === "\r\n") {
				output += part;
				atLineStart = true;
				continue;
			}
			if (atLineStart) output += `[${name}] `;
			output += part;
			atLineStart = false;
		}
		stream.write(output);
	};
}

function readPort(name, fallback) {
	const value = Number(process.env[name] || fallback);
	if (!Number.isInteger(value) || value < 1 || value > 65535) {
		console.error(`[dev] ${name} must be an integer between 1 and 65535.`);
		process.exit(1);
	}
	return value;
}
