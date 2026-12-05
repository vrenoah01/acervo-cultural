import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');

// Mapeia arquivos de vendor para caminhos planos em dist/vendor/ (sem subpastas "dist/" ou "node_modules/")
const vendorMappings = [
  {
    srcRel: 'node_modules/bootstrap/dist/css/bootstrap.min.css',
    destRel: 'vendor/bootstrap.min.css'
  },
  {
    srcRel: 'node_modules/bootstrap/dist/js/bootstrap.bundle.min.js',
    destRel: 'vendor/bootstrap.bundle.min.js'
  },
  {
    srcRel: 'node_modules/jquery/dist/jquery.min.js',
    destRel: 'vendor/jquery.min.js'
  },
  {
    srcRel: 'node_modules/jquery-mask-plugin/dist/jquery.mask.min.js',
    destRel: 'vendor/jquery.mask.min.js'
  }
];

function rewriteHtmlVendorPaths(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      rewriteHtmlVendorPaths(fullPath);
    } else if (entry.isFile() && entry.name.endsWith('.html')) {
      let html = fs.readFileSync(fullPath, 'utf8');
      const original = html;
      for (const { srcRel, destRel } of vendorMappings) {
        html = html.split(srcRel).join(destRel);
      }
      if (html !== original) {
        fs.writeFileSync(fullPath, html, 'utf8');
      }
    }
  }
}

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });

// Desabilita o Jekyll no GitHub Pages
fs.writeFileSync(path.join(distDir, '.nojekyll'), '', 'utf8');

// Página raiz que redireciona automaticamente para ./app/index.html
const redirectHtml = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="refresh" content="0; url=./app/index.html">
  <title>LATINA — Acervo Cultural</title>
  <script>
    window.location.replace('./app/index.html');
  </script>
</head>
<body style="font-family: Georgia, serif; background: #faf9f5; color: #1a1c1a; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0;">
  <main style="text-align: center; padding: 2rem;">
    <h1 style="margin-bottom: 0.5rem;">LATINA</h1>
    <p>Redirecionando para o acervo cultural...</p>
    <p><a href="./app/index.html" style="color: #C85C3B;">Acessar o site agora</a></p>
  </main>
</body>
</html>
`;
fs.writeFileSync(path.join(distDir, 'index.html'), redirectHtml, 'utf8');

// Copia app/ e assets/
fs.cpSync(path.join(rootDir, 'app'), path.join(distDir, 'app'), { recursive: true });
if (fs.existsSync(path.join(rootDir, 'assets'))) {
  fs.cpSync(path.join(rootDir, 'assets'), path.join(distDir, 'assets'), { recursive: true });
}

// Copia os arquivos de vendor para dist/vendor/
for (const { srcRel, destRel } of vendorMappings) {
  const src = path.join(rootDir, srcRel);
  const dest = path.join(distDir, destRel);
  if (!fs.existsSync(src)) {
    throw new Error(`Arquivo de dependência ausente: ${srcRel}`);
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

// Reescreve caminhos de node_modules/... para vendor/... apenas na saída dist/
rewriteHtmlVendorPaths(path.join(distDir, 'app'));

console.log('Build para GitHub Pages gerado com sucesso em dist/ (vendor plano)');
