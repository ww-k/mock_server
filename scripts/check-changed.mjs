import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const packageRoot = fileURLToPath(new URL("..", import.meta.url));

function getGitFiles(args) {
	return execFileSync("git", args, {
		cwd: packageRoot,
		encoding: "utf8",
	})
		.split("\0")
		.filter(Boolean);
}

const changedFiles = new Set([
	...getGitFiles([
		"diff",
		"--relative",
		"--name-only",
		"-z",
		"--diff-filter=ACMR",
		"HEAD",
		"--",
		".",
	]),
	...getGitFiles([
		"ls-files",
		"--others",
		"--exclude-standard",
		"-z",
		"--",
		".",
	]),
]);

const files = [...changedFiles]
	.map((file) => path.resolve(packageRoot, file))
	.filter((file) => existsSync(file) && statSync(file).isFile());
const typeScriptFiles = files.filter((file) =>
	/\.(?:mts|cts|ts|tsx)$/.test(file),
);
const goFiles = files.filter((file) => file.endsWith(".go"));
const goServerDir = path.join(packageRoot, "src-server");
const biomeFiles = files.filter((file) => !goFiles.includes(file));

if (files.length === 0) {
	console.log("No uncommitted files to check.");
	process.exit(0);
}

let biomeStatus = 0;
if (biomeFiles.length > 0) {
	const biomeBin = path.join(
		packageRoot,
		"node_modules",
		"@biomejs",
		"biome",
		"bin",
		"biome",
	);
	const biomeResult = spawnSync(
		process.execPath,
		[biomeBin, "check", "--", ...biomeFiles],
		{ cwd: packageRoot, stdio: "inherit" },
	);

	biomeStatus = biomeResult.error ? 1 : (biomeResult.status ?? 1);
	if (biomeResult.error) console.error(biomeResult.error.message);
}

let goStatus = 0;
if (goFiles.length > 0) {
	const gofmtResult = spawnSync("gofmt", ["-l", "--", ...goFiles], {
		encoding: "utf8",
	});

	if (gofmtResult.error) {
		console.error(gofmtResult.error.message);
		goStatus = 1;
	} else {
		const unformatted = gofmtResult.stdout.split(/\r?\n/).filter(Boolean);
		if (unformatted.length > 0) {
			console.error(
				"Go files are not gofmt-formatted (run 'npm run format:changed'):",
			);
			for (const file of unformatted) console.error(`  ${file}`);
			goStatus = 1;
		}
		goStatus = Math.max(goStatus, gofmtResult.status ?? 0);
	}

	const vetResult = spawnSync("go", ["vet", "./..."], {
		cwd: goServerDir,
		stdio: "inherit",
	});

	if (vetResult.error) {
		console.error(vetResult.error.message);
		goStatus = 1;
	} else {
		goStatus = Math.max(goStatus, vetResult.status ?? 1);
	}
}

const nonTsStatus = Math.max(biomeStatus, goStatus);
if (typeScriptFiles.length === 0) {
	console.log("No changed TypeScript files to check.");
	process.exitCode = nonTsStatus;
	process.exit();
}

const tsconfigPath = path.join(packageRoot, "tsconfig.json");
const tscBin = path.join(
	packageRoot,
	"node_modules",
	"typescript",
	"bin",
	"tsc",
);
const tscResult = spawnSync(
	process.execPath,
	[tscBin, "--noEmit", "--project", tsconfigPath, "--pretty", "false"],
	{ cwd: packageRoot, stdio: "inherit" },
);

if (tscResult.error) {
	console.error(tscResult.error.message);
	process.exitCode = Math.max(nonTsStatus, 1);
} else {
	process.exitCode = Math.max(nonTsStatus, tscResult.status ?? 1);
}
