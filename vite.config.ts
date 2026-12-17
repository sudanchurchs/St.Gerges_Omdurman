import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig, type ViteDevServer } from 'vite';

interface StaticFamilyRouteMeta {
  id: string;
  name: string;
  stageLabel: string;
  patronName: string;
}

const CHURCH_FULL_NAME = 'أسر كنيسة الشهيد العظيم مارجرجس بأم درمان، السودان';
const CHURCH_SHORT_NAME = 'أسر كنيسة مارجرجس بأم درمان';

function loadStaticFamilyRoutes(): StaticFamilyRouteMeta[] {
  try {
    const raw = fs.readFileSync(path.resolve(__dirname, 'src/data/familyRoutes.json'), 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function escapeHtmlAttr(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildFamilyHtmlDocument(
  baseHtml: string,
  family: StaticFamilyRouteMeta
): string {
  const safeId = escapeHtmlAttr(family.id);
  const stagePart =
    family.stageLabel && family.stageLabel.trim() !== family.name.trim()
      ? ` (${family.stageLabel.trim()})`
      : '';
  const patronPart = family.patronName?.trim()
    ? ` — شفيع الأسرة: ${family.patronName.trim()}`
    : '';

  const pageTitle = `${family.name.trim()} — ${CHURCH_FULL_NAME}`;
  const ogTitle = `${family.name.trim()} — تابعة ل${CHURCH_SHORT_NAME}`;
  const description = `الرابط الخاص بخدمة ${family.name.trim()}${stagePart}${patronPart} — تابعة ل${CHURCH_FULL_NAME}. تسجيل الحضور والافتقاد والمتابعة الروحية وأعياد الميلاد بمزامنة فورية.`;

  let html = baseHtml;

  // Inject trailing-slash safety guard + <base href="../../" /> + family marker right after viewport meta
  const headInjection = `<meta name="app-family-id" content="${safeId}" />
    <script>if(/\\/f\\/[^/]+$/.test(location.pathname)){location.replace(location.pathname+'/'+location.search+location.hash);}</script>
    <base href="../../" />`;

  html = html.replace(
    /(<meta\s+name="viewport"[^>]*>)/i,
    `$1\n    ${headInjection}`
  );

  // Replace <title>
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlAttr(pageTitle)}</title>`);

  // Replace description, OG, Twitter, Schema.org itemprop metadata
  html = html.replace(
    /(<meta\s+name="description"\s+content=")[^"]*(")/i,
    `$1${escapeHtmlAttr(description)}$2`
  );
  html = html.replace(
    /(<meta\s+property="og:title"\s+content=")[^"]*(")/i,
    `$1${escapeHtmlAttr(ogTitle)}$2`
  );
  html = html.replace(
    /(<meta\s+property="og:description"\s+content=")[^"]*(")/i,
    `$1${escapeHtmlAttr(description)}$2`
  );
  html = html.replace(
    /(<meta\s+name="twitter:title"\s+content=")[^"]*(")/i,
    `$1${escapeHtmlAttr(ogTitle)}$2`
  );
  html = html.replace(
    /(<meta\s+name="twitter:description"\s+content=")[^"]*(")/i,
    `$1${escapeHtmlAttr(description)}$2`
  );
  html = html.replace(
    /(<meta\s+itemprop="name"\s+content=")[^"]*(")/i,
    `$1${escapeHtmlAttr(ogTitle)}$2`
  );
  html = html.replace(
    /(<meta\s+itemprop="description"\s+content=")[^"]*(")/i,
    `$1${escapeHtmlAttr(description)}$2`
  );

  // Update JSON-LD title and description safely
  html = html.replace(
    /<script type="application\/ld\+json">[\s\S]*?<\/script>/i,
    `<script type="application/ld+json">${JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: ogTitle,
      applicationCategory: 'LifestyleApplication',
      operatingSystem: 'All',
      inLanguage: 'ar',
      image: './og-preview.jpg',
      description,
    })}</script>`
  );

  return html;
}

export default defineConfig(() => {
  const familyRoutes = loadStaticFamilyRoutes();
  const routeById = new Map(familyRoutes.map((f) => [f.id, f]));

  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'family-sublink-dev-server',
        configureServer(server: ViteDevServer) {
          server.middlewares.use(async (req, res, next) => {
            const rawUrl = req.url || '';
            const [pathname, searchPart] = rawUrl.split('?');
            const matchNoSlash = /^\/f\/([a-zA-Z0-9_-]+)$/.exec(pathname);
            if (matchNoSlash) {
              const target = `/f/${matchNoSlash[1]}/${searchPart ? `?${searchPart}` : ''}`;
              res.statusCode = 302;
              res.setHeader('Location', target);
              res.end();
              return;
            }

            const matchSlash = /^\/f\/([a-zA-Z0-9_-]+)\/(?:index\.html)?$/.exec(pathname);
            if (!matchSlash) {
              next();
              return;
            }

            const famId = matchSlash[1];
            const famMeta = routeById.get(famId) ?? {
              id: famId,
              name: 'أسرة الكنيسة',
              stageLabel: '',
              patronName: '',
            };

            try {
              const template = fs.readFileSync(path.resolve(__dirname, 'index.html'), 'utf8');
              const transformed = await server.transformIndexHtml(rawUrl, template);
              const customHtml = buildFamilyHtmlDocument(transformed, famMeta);
              res.statusCode = 200;
              res.setHeader('Content-Type', 'text/html; charset=utf-8');
              res.end(customHtml);
            } catch (err) {
              next(err as Error);
            }
          });
        },
      },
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
      {
        name: 'gh-pages-static-entry-bridge',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          if (!fs.existsSync(distDir)) return;

          // Strip any raw uploaded data files (.pdf, .htm, .xml, .md) from production output
          const aistudioDir = path.join(distDir, 'assets', 'aistudio');
          if (fs.existsSync(aistudioDir)) {
            fs.rmSync(aistudioDir, { recursive: true, force: true });
          }

          // Generate per-family static HTML entry pages with rich OpenGraph Link Previews
          const indexHtmlPath = path.join(distDir, 'index.html');
          if (fs.existsSync(indexHtmlPath)) {
            const builtIndexHtml = fs.readFileSync(indexHtmlPath, 'utf8');
            for (const fam of familyRoutes) {
              const famDir = path.join(distDir, 'f', fam.id);
              fs.mkdirSync(famDir, { recursive: true });
              fs.writeFileSync(
                path.join(famDir, 'index.html'),
                buildFamilyHtmlDocument(builtIndexHtml, fam),
                'utf8'
              );
            }
            fs.copyFileSync(indexHtmlPath, path.join(distDir, '404.html'));
          }
          fs.writeFileSync(path.join(distDir, '.nojekyll'), '');

          // Copy production bundle to ./app/ bridge for branch static hosting
          const bridgeDir = path.resolve(__dirname, 'app');
          fs.rmSync(bridgeDir, { recursive: true, force: true });
          fs.cpSync(distDir, bridgeDir, { recursive: true, force: true });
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
