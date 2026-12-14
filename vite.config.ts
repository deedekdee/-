import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import { build as viteBuild, defineConfig, Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

async function buildPortableSingleFileHtml(rootDir: string): Promise<string> {
  const result = await viteBuild({
    configFile: false,
    mode: 'production',
    root: rootDir,
    base: './',
    logLevel: 'silent',
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(rootDir, '.'),
      },
    },
    define: {
      'process.env.NODE_ENV': JSON.stringify('production'),
    },
    build: {
      write: false,
      sourcemap: false,
      minify: 'esbuild',
      assetsInlineLimit: 4 * 1024 * 1024,
      cssCodeSplit: false,
      rollupOptions: {
        input: path.resolve(rootDir, 'src/main.tsx'),
        output: {
          format: 'iife',
          name: 'BunyawatLibraryPortable',
          inlineDynamicImports: true,
        },
      },
    },
  });

  const outputs = Array.isArray(result) ? result : [result];
  let jsCode = '';
  const cssParts: string[] = [];

  for (const out of outputs) {
    if (!('output' in out)) continue;
    for (const chunkOrAsset of out.output) {
      if (chunkOrAsset.type === 'chunk' && chunkOrAsset.isEntry) {
        jsCode = chunkOrAsset.code;
      } else if (chunkOrAsset.type === 'asset' && chunkOrAsset.fileName.endsWith('.css')) {
        const source =
          typeof chunkOrAsset.source === 'string'
            ? chunkOrAsset.source
            : Buffer.from(chunkOrAsset.source).toString('utf-8');
        cssParts.push(source);
      }
    }
  }

  let iconDataUri = '';
  const iconPath = path.resolve(rootDir, 'public/icon.svg');
  if (fs.existsSync(iconPath)) {
    const svgBase64 = fs.readFileSync(iconPath).toString('base64');
    iconDataUri = `data:image/svg+xml;base64,${svgBase64}`;
  }

  const safeCss = cssParts.join('\n').replace(/<\/(style)/gi, '<\\/$1');
  const safeJs = jsCode.replace(/<\/(script)/gi, '<\\/$1');

  return `<!doctype html>
<html lang="th" class="dark">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>บรรณารักษ์ดิจิทัล — ระบบบริหารงานห้องสมุดโรงเรียน (Portable / Offline)</title>
    ${iconDataUri ? `<link rel="icon" type="image/svg+xml" href="${iconDataUri}" />` : ''}
    <style>${safeCss}</style>
  </head>
  <body class="bg-[#0B0D12] text-[#F5F7FA] antialiased selection:bg-[#E50914]/25 selection:text-white">
    <div id="root"></div>
    <!--__PORTABLE_DATA_HOOK__-->
    <script>${safeJs}</script>
  </body>
</html>`;
}

function runProductionViteBuild(rootDir: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const viteBin = path.resolve(rootDir, 'node_modules/vite/bin/vite.js');
    execFile(
      process.execPath,
      [viteBin, 'build'],
      {
        cwd: rootDir,
        env: { ...process.env, NODE_ENV: 'production' },
        maxBuffer: 10 * 1024 * 1024,
      },
      (err) => {
        if (err) reject(err);
        else resolve();
      },
    );
  });
}

function portableBundlePlugin(): Plugin {
  const rootDir = __dirname;
  const distPortablePath = path.resolve(rootDir, 'dist/portable-app.html');
  let devDirty = true;
  let pendingBuild: Promise<string> | null = null;

  const getOrBuildHtml = async () => {
    if (!devDirty && fs.existsSync(distPortablePath)) {
      return fs.readFileSync(distPortablePath, 'utf-8');
    }
    if (!pendingBuild) {
      pendingBuild = (async () => {
        try {
          if (process.env.NODE_ENV === 'production') {
            return await buildPortableSingleFileHtml(rootDir);
          }
          // Run true NODE_ENV=production build in isolated child process so jsxDEV is never emitted
          await runProductionViteBuild(rootDir);
          devDirty = false;
          return fs.readFileSync(distPortablePath, 'utf-8');
        } finally {
          pendingBuild = null;
        }
      })();
    }
    return pendingBuild;
  };

  return {
    name: 'bunyawat-portable-singlefile',
    configureServer(server) {
      server.watcher.on('change', (changedPath) => {
        if (changedPath.includes(`${path.sep}src${path.sep}`)) {
          devDirty = true;
        }
      });

      server.middlewares.use(async (req, res, next) => {
        const cleanUrl = (req.url || '').split('?')[0];
        if (cleanUrl !== '/portable-app.html') {
          next();
          return;
        }
        try {
          const html = await getOrBuildHtml();
          res.statusCode = 200;
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(html);
        } catch (err) {
          res.statusCode = 500;
          res.end(`Failed to build portable app: ${err instanceof Error ? err.message : String(err)}`);
        }
      });
    },
    async closeBundle(error?: Error) {
      if (error) return;
      const distDir = path.resolve(rootDir, 'dist');
      if (!fs.existsSync(distDir)) return;
      const html = await buildPortableSingleFileHtml(rootDir);
      fs.writeFileSync(path.resolve(distDir, 'portable-app.html'), html, 'utf-8');
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      portableBundlePlugin(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'บรรณารักษ์ดิจิทัล — โปรแกรมบริหารงานห้องสมุด',
          short_name: 'ห้องสมุด',
          description:
            'โปรแกรมบริหารงานห้องสมุดโรงเรียนครบวงจรสำหรับบรรณารักษ์ ยืม-คืนบาร์โค้ด นำเข้าข้อมูล 30,000 รายการ นับผู้เข้าใช้บริการ และสืบค้น OPAC',
          theme_color: '#0B0D12',
          background_color: '#0B0D12',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,jpg,woff,woff2}'],
          globIgnores: ['portable-app.html'],
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
