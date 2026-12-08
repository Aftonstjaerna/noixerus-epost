// Bygger gränssnittet till dist/ (används av både Electron och Android)
import * as esbuild from 'esbuild';
import fs from 'node:fs';

const prod = process.argv.includes('--prod') || process.env.NODE_ENV === 'production';
fs.mkdirSync('dist', { recursive: true });
await esbuild.build({
  entryPoints: ['src/ui/main.jsx'],
  bundle: true,
  outfile: 'dist/app.js',
  format: 'esm',
  target: ['chrome100'],
  jsx: 'automatic',
  jsxImportSource: 'preact',
  minify: prod,
  sourcemap: !prod,
  loader: { '.png': 'file' },
  define: { 'process.env.NODE_ENV': prod ? '"production"' : '"development"' },
  logLevel: 'warning',
});
await esbuild.build({
  entryPoints: ['src/core/search-worker.js'],
  bundle: true,
  outfile: 'dist/search-worker.js',
  format: 'iife',
  target: ['chrome100'],
  minify: prod,
  logLevel: 'warning',
});
// Inbyggda typsnitt: bara latinska woff2-filer (räcker för svenska)
{
  const { BUNDLED } = await import('./src/ui/fonts.js');
  fs.mkdirSync('dist/fonts', { recursive: true });
  let css = '';
  for (const f of BUNDLED) {
    for (const w of f.weights) {
      const file = `${f.pkg}-latin-${w}-normal.woff2`;
      const src = `node_modules/@fontsource/${f.pkg}/files/${file}`;
      if (!fs.existsSync(src)) { console.warn('saknas', src); continue; }
      fs.copyFileSync(src, 'dist/fonts/' + file);
      css += `@font-face{font-family:'${f.name}';font-style:normal;font-display:swap;font-weight:${w};src:url(fonts/${file}) format('woff2');}\n`;
    }
  }
  fs.writeFileSync('dist/fonts.css', css);
}
fs.writeFileSync('dist/index.html', `<!doctype html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#2563eb">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob: https: http:; frame-src 'self' about: data:; media-src 'self' blob: mediastream:; connect-src 'self' https: capacitor: http://localhost https://localhost">
<title>Noixerus E-post 0.10.51</title>
<link rel="stylesheet" href="fonts.css">
<link rel="stylesheet" href="app.css">
<link rel="icon" href="icon.png">
</head>
<body>
<div id="root"></div>
<script type="module" src="app.js"></script>
</body>
</html>
`);
for (const f of ['icon.png', 'icon.ico']) if (fs.existsSync('assets/' + f)) fs.copyFileSync('assets/' + f, 'dist/' + f);
console.log('Byggt till dist/' + (prod ? ' (produktion)' : ''));
