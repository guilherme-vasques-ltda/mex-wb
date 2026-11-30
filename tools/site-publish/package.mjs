import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

export const WORKER = 'mexerica-site';
const sourceSha = /^[a-f0-9]{40}$/;
const maxFile = 512 * 1024;
const roots = ['.assetsignore', 'site', 'worker', 'wrangler.jsonc'];
const text = /\.(?:css|html|js|jsonc?|svg|txt|xml)$/;
const media = /\.(?:avif|ico|png|webp|woff2)$/;
const expected = {
  name: WORKER,
  main: './worker/index.js',
  compatibility_date: '2026-11-01',
  assets: {
    directory: './site', binding: 'ASSETS', run_worker_first: true,
    not_found_handling: '404-page', html_handling: 'auto-trailing-slash',
  },
  workers_dev: false,
  observability: { enabled: false },
  routes: ['mexerica.app', 'www.mexerica.app'].map(pattern => ({ pattern, custom_domain: true })),
};

export function requireGate(ok, message) {
  if (!ok) throw new Error(message);
}

function allowed(path, directory) {
  if (!directory && ['.assetsignore', 'worker/index.js', 'wrangler.jsonc'].includes(path)) return true;
  if (directory && ['site', 'worker'].includes(path)) return true;
  return path.startsWith('site/') && path.split('/').every(part =>
    /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(part) &&
    !/^(?:commercial|private|internal|secret|credentials?|node_modules|vendor|backup|env)(?:[._-]|$)/i.test(part)
  ) && (directory || text.test(path) || media.test(path));
}

export function build(sourceRepo, target, source) {
  const git = (...args) => execFileSync('git', ['-C', sourceRepo, ...args], { stdio: ['ignore', 'pipe', 'ignore'] });
  requireGate(sourceSha.test(source) && git('rev-parse', 'HEAD').toString().trim() === source, 'Checkout de conteúdo fora do SHA autorizado.');
  const entries = git('ls-tree', '-rlz', source, '--', ...roots).toString().split('\0').filter(Boolean);
  requireGate(entries.length > 3 && entries.length <= 192, 'Quantidade de arquivos fora do limite.');
  mkdirSync(target, { mode: 0o700 });
  for (const entry of entries) {
    const match = /^100644 blob ([0-9a-f]{40}) +([0-9]+)\t([^\n]+)$/.exec(entry);
    requireGate(match && allowed(match[3], false) && Number(match[2]) <= maxFile, 'Entrada fora da lista de publicação.');
    const [, oid, size, path] = match;
    const dest = join(target, path);
    const bytes = git('cat-file', 'blob', oid);
    requireGate(bytes.length === Number(size), 'Tamanho divergente na origem.');
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, bytes, { flag: 'wx' });
  }
  return inspect(target).digest;
}

function inspect(target) {
  requireGate(lstatSync(target).isDirectory(), 'Pacote inválido.');
  requireGate(isDeepStrictEqual(readdirSync(target).sort(), roots), 'Raiz do pacote divergente.');
  const files = new Map();
  let total = 0;
  function walk(path) {
    const full = join(target, path);
    const stat = lstatSync(full);
    requireGate(allowed(path, stat.isDirectory()), 'Caminho fora da lista de publicação.');
    if (stat.isDirectory()) {
      const children = readdirSync(full).sort();
      requireGate(children.length > 0 && path.split('/').length <= 12, 'Diretório vazio ou profundo demais.');
      for (const name of children) walk(`${path}/${name}`);
      return;
    }
    requireGate(stat.isFile() && stat.nlink === 1 && !(stat.mode & 0o111) && stat.size <= maxFile, 'Tipo ou tamanho de arquivo inválido.');
    total += stat.size;
    requireGate(total <= 4 * 1024 * 1024 && files.size < 192, 'Pacote acima do limite.');
    files.set(path, readFileSync(full));
  }
  for (const path of roots) walk(path);
  requireGate(files.has('site/index.html') && files.has('worker/index.js'), 'Entrada obrigatória ausente.');
  requireGate(files.get('.assetsignore')?.toString().trim() === '*', 'Proteção da raiz divergente.');
  let cfg;
  try { cfg = JSON.parse(files.get('wrangler.jsonc')); } catch { throw new Error('Configuração inválida.'); }
  requireGate(isDeepStrictEqual(cfg, expected), 'Worker, domínios, binding ou configuração divergentes.');
  const manifest = Array.from(files, ([path, bytes]) => [path, createHash('sha256').update(bytes).digest('hex')]);
  return { files, digest: createHash('sha256').update(JSON.stringify(manifest)).digest('hex') };
}

export function verify(target, digest) {
  requireGate(/^[0-9a-f]{64}$/.test(digest) && inspect(target).digest === digest, 'Pacote diferente do validado no preflight.');
}

function normalize(s) {
  return s.normalize('NFKC').replace(/[\u200B-\u200D\uFEFF]/g, '');
}

export function scanContent(target, protectedList) {
  requireGate(typeof protectedList === 'string' && protectedList.length <= 16_384, 'Lista protegida do scanner ausente ou inválida.');
  const terms = protectedList.split(/\r?\n/).map(term => normalize(term.trim()).toLowerCase()).filter(Boolean);
  requireGate(terms.length > 0 && terms.length <= 256 && terms.every(term => term.length >= 3 && term.length <= 256 && !/\p{Cc}/u.test(term)),
    'Lista protegida do scanner vazia ou inválida.');
  const internal = /\b(?:(?:localhost|[\w-]+\.(?:internal|local|lan|corp|localdomain))\b|(?:runner|developer)[-_ ]only\b|(?:not for (?:public|publication)|do not publish|internal (?:only|use only)|uso interno|não publicar)\b)|\/(?:commercial|\.github|\.git)(?:\/|\b)/i;
  const ticket = /\b(?!UTF-\d|APACHE-\d|AGPL-\d|LICENSE-\d)[A-Z]{2,10}-\d{1,8}\b/;
  const privateIp = /(?:^|[^\d.])(?:(?:10|127)\.\d{1,3}|192\.168|169\.254|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}(?![\d.])/;
  const decoder = new TextDecoder('utf-8', { fatal: true });
  for (const [path, bytes] of inspect(target).files) {
    const source = normalize(text.test(path) ? `${path}\n${decoder.decode(bytes)}` : path);
    const decoded = normalize(source.replace(/&#(?:x([0-9a-f]{1,6})|(\d{1,7}));|\\u([0-9a-f]{4})|%([0-9a-f]{2})/gi,
      (value, hex, decimal, escape, encoded) => {
        const point = decimal ? Number(decimal) : parseInt(hex ?? escape ?? encoded, 16);
        return point <= 0x10ffff ? String.fromCodePoint(point) : value;
      }));
    for (const value of [source, decoded]) {
      requireGate(!internal.test(value) && !ticket.test(value) && !privateIp.test(value) && !terms.some(term => value.toLowerCase().includes(term)),
        'Scanner de publicação: conteúdo interno detectado.');
    }
  }
}
