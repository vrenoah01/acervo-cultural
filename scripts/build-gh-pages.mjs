import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');

const vendorFiles = [
  'node_modules/bootstrap/dist/css/bootstrap.min.css',
  'node_modules/bootstrap/dist/js/bootstrap.bundle.min.js',
  'node_modules/jquery/dist/jquery.min.js',
  'node_modules/jquery-mask-plugin/dist/jquery.mask.min.js'
];

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });

// Desabilita o Jekyll no GitHub Pages para servir node_modules/ sem bloqueio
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

// Copia apenas os arquivos estáticos de vendor necessários para as páginas
for (const relPath of vendorFiles) {
  const src = path.join(rootDir, relPath);
  const dest = path.join(distDir, relPath);
  if (!fs.existsSync(src)) {
    throw new Error(`Arquivo de dependência ausente: ${relPath}`);
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

console.log('Build para GitHub Pages gerado com sucesso em dist/');
