# Mock Server

Development uses Node.js 24+, pnpm, React 19, Rsbuild and TypeScript. The API server uses Go and Gin.

## Development

```sh
pnpm --dir src-webui install
pnpm dev
```

The web UI listens on `MOCK_SERVER_DEV_CLIENT_PORT` (default `9070`). Gin listens on `MOCK_SERVER_PORT` (default `9080`). Requests under `/api` from the web UI are proxied to Gin.

## Build and run

```sh
pnpm build
pnpm start
```

The build writes the server binaries to `dist/server` and the web UI to `dist/client`. The Go build disables CGO and produces Linux AMD64 plus a binary for the current machine.

When running the binary outside the project root, place `client` beside the `server` directory under `dist`, or set `MOCK_SERVER_CLIENT_DIR` to the client assets directory.
