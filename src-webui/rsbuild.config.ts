import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectDirectory = fileURLToPath(new URL('.', import.meta.url));
const serverPort = Number(process.env.MOCK_SERVER_PORT || 9080);
const clientPort = Number(process.env.MOCK_SERVER_DEV_CLIENT_PORT || 9070);

export default defineConfig({
  plugins: [pluginReact()],
  server: {
    host: '127.0.0.1',
    port: clientPort,
    strictPort: true,
    proxy: {
      '/api': `http://127.0.0.1:${serverPort}`,
    },
  },
  source: {
    entry: {
      index: resolve(projectDirectory, 'src/index.tsx'),
    },
    define: {
      'import.meta.env.MOCK_SERVER_PORT': JSON.stringify(serverPort),
    },
  },
  html: {
    template: resolve(projectDirectory, 'src/index.html'),
  },
  output: {
    distPath: {
      root: resolve(projectDirectory, '../dist/client'),
    },
    cleanDistPath: true,
  },
});
