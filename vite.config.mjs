import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig, loadEnv } from 'vite';

const requireFromProject = createRequire(import.meta.url);
const optimizedPackages = ['react', 'react-dom', 'scheduler'];

function isOptimizedPackagePath(value) {
  const normalized = value.replace(/\\/g, '/');
  return optimizedPackages.some((pkg) => normalized.includes(`/node_modules/${pkg}/`));
}

function safeWorkspaceResolvePlugin(projectRoot) {
  return {
    name: 'safe-workspace-resolve',
    setup(build) {
      build.onResolve({ filter: /.*/ }, (args) => {
        if (
          args.path.startsWith('\0') ||
          args.path.startsWith('node:') ||
          /^[a-z]+:\/\//.test(args.path)
        ) {
          return;
        }

        const baseDir = args.resolveDir || projectRoot;
        const target = args.path.startsWith('.')
          ? path.resolve(baseDir, args.path)
          : args.path;
        const shouldResolve =
          (path.isAbsolute(target) && isOptimizedPackagePath(target)) ||
          (args.path.startsWith('.') && isOptimizedPackagePath(args.importer)) ||
          optimizedPackages.some((pkg) => args.path === pkg || args.path.startsWith(`${pkg}/`));

        if (!shouldResolve) {
          return;
        }

        try {
          return {
            path: path.isAbsolute(target)
              ? requireFromProject.resolve(target)
              : requireFromProject.resolve(target, { paths: [baseDir, projectRoot] }),
          };
        } catch {
          return;
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  const projectRoot = fileURLToPath(new URL('.', import.meta.url));

  return {
    base: './',
    plugins: [react(), tailwindcss()],
    esbuild: {
      jsx: 'automatic',
      jsxImportSource: 'react',
    },
    define: {
      'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY),
    },
    resolve: {
      alias: {
        '@': projectRoot,
        'socket.io-client': path.resolve(
          projectRoot,
          'node_modules/socket.io-client/dist/socket.io.esm.min.js',
        ),
      },
    },
    optimizeDeps: {
      noDiscovery: true,
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-dev-runtime',
        'react/jsx-runtime',
      ],
      esbuildOptions: {
        absWorkingDir: projectRoot,
        plugins: [safeWorkspaceResolvePlugin(projectRoot)],
      },
    },
    server: {
      // HMR can be disabled in constrained editors with DISABLE_HMR=true.
      hmr: process.env.DISABLE_HMR !== 'true',
    },
  };
});
