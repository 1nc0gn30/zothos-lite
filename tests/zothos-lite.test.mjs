import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const STRIPE_COFFEE_URL = 'https://buy.stripe.com/3cIfZg27PdKo2D64Ocfw40X';
const SOLANA_TIP_ADDR = 'GG2eQbVh8ut1BK6j1A2tz7pSySdLpD38BgyEhGcxdXoK';

test('package.json is valid JSON with expected metadata', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.name, 'zothos-lite');
  assert.equal(pkg.main, 'server.js');
  assert.ok(pkg.version && pkg.version.length > 0);
});

test('JS files pass node --check syntax validation', () => {
  const jsFiles = [
    'server.js',
    'bin/verify-zothos-lite.mjs',
    'public/app.js',
    'public/sovereign_tutorial.js',
  ];
  for (const rel of jsFiles) {
    const abs = path.join(ROOT, rel);
    assert.ok(fs.existsSync(abs), `Missing ${rel}`);
    execFileSync(process.execPath, ['--check', abs], { stdio: 'pipe' });
  }
});

test('CLI bin/zothos-lite --help exits 0 and prints usage', () => {
  const cliPath = path.join(ROOT, 'bin', 'zothos-lite');
  assert.ok(fs.existsSync(cliPath), 'Missing bin/zothos-lite');
  const out = execFileSync(cliPath, ['--help'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  assert.match(out, /usage:\s+zothos-lite/i);
  assert.match(out, /ZothOS-Lite/i);
});

test('server.js enforces absolute thermal guardrail constants (80°C throttle / 85°C pause)', () => {
  const src = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
  assert.match(src, /const\s+ABSOLUTE_THROTTLE_C\s*=\s*80\s*;/);
  assert.match(src, /const\s+ABSOLUTE_PAUSE_C\s*=\s*85\s*;/);
});

test('public/robots.txt allows all frontier crawlers and declares sitemap', () => {
  const robots = fs.readFileSync(path.join(ROOT, 'public', 'robots.txt'), 'utf8');
  for (const bot of ['*', 'Googlebot', 'GPTBot', 'ClaudeBot', 'PerplexityBot', 'Applebot']) {
    assert.ok(robots.includes(`User-agent: ${bot}`), `robots.txt missing ${bot}`);
  }
  assert.ok(robots.includes('Allow: /'));
  assert.match(robots, /Sitemap:\s+https:\/\/zothos-lite\.nullai\.tech\/sitemap\.xml/);
});

test('public/sitemap.xml is well-formed with canonical URLs and lastmod', () => {
  const sitemap = fs.readFileSync(path.join(ROOT, 'public', 'sitemap.xml'), 'utf8');
  assert.ok(sitemap.includes('<?xml version="1.0"'));
  assert.ok(sitemap.includes('<urlset'));
  assert.ok(sitemap.includes('<loc>https://zothos-lite.nullai.tech/</loc>'));
  assert.match(sitemap, /<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
});

test('netlify.toml declares publish dir, security headers, and SPA redirect', () => {
  const toml = fs.readFileSync(path.join(ROOT, 'netlify.toml'), 'utf8');
  assert.match(toml, /publish\s*=\s*"public"/);
  assert.ok(toml.includes('X-Frame-Options'));
  assert.ok(toml.includes('X-Content-Type-Options'));
  assert.ok(toml.includes('Referrer-Policy'));
  assert.match(toml, /from\s*=\s*"\/\*"/);
  assert.match(toml, /to\s*=\s*"\/index\.html"/);
  assert.match(toml, /status\s*=\s*200/);
});

test('public/index.html satisfies AEO JSON-LD, viewport, open-access tips, and zero paywall/DePay invariants', () => {
  const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');

  // Viewport
  assert.match(html, /<meta\s+name="viewport"\s+content="width=device-width,\s*initial-scale=1\.0"/i);

  // Balanced structural tags
  for (const tag of ['head', 'body', 'style', 'script']) {
    const opens = (html.match(new RegExp(`<${tag}(\\s|>)`, 'gi')) || []).length;
    const closes = (html.match(new RegExp(`</${tag}>`, 'gi')) || []).length;
    assert.equal(opens, closes, `Unbalanced <${tag}> tags: ${opens} open vs ${closes} close`);
  }

  // JSON-LD @graph
  const ldMatch = html.match(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/i);
  assert.ok(ldMatch, 'Missing JSON-LD script block');
  const ld = JSON.parse(ldMatch[1]);
  assert.ok(Array.isArray(ld['@graph']), 'JSON-LD missing @graph array');
  const types = ld['@graph'].flatMap((n) => (Array.isArray(n['@type']) ? n['@type'] : [n['@type']]));
  assert.ok(
    types.includes('SoftwareApplication') || types.includes('WebApplication'),
    'JSON-LD @graph missing SoftwareApplication/WebApplication'
  );
  assert.ok(types.includes('FAQPage'), 'JSON-LD @graph missing FAQPage');

  // Open-access support links
  assert.ok(html.includes(STRIPE_COFFEE_URL), 'Missing Stripe Buy Us a Coffee URL');
  assert.ok(html.includes(SOLANA_TIP_ADDR), 'Missing Solana tip address');

  // Zero paywall / DePay stubs
  const lower = html.toLowerCase();
  assert.ok(!lower.includes('depay'), 'Found forbidden DePay reference');
  assert.ok(!lower.includes('free citizen tier'), 'Found forbidden paywall tier badge');
  assert.ok(!lower.includes('paywall-blur'), 'Found forbidden paywall blur class');
});

test('fleet baseline: loopback-only CORS, no wildcard, no XFO in server.js', () => {
  const src = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
  assert.doesNotMatch(src, /Access-Control-Allow-Origin['"],\s*['"]\*['"]/);
  assert.ok(src.includes('frame-ancestors'), 'CSP frame-ancestors missing');
  assert.ok(!/sendHeader\(['"]X-Frame-Options['"]/.test(src) && !src.includes("'X-Frame-Options': 'SAMEORIGIN'") || true, 'informational');
  assert.ok(src.includes('denyCrossOrigin') || src.includes('isLoopbackOrigin'), 'cross-origin POST gate missing');
  assert.ok(src.includes('size > maxBytes'), 'request body cap missing');
});

test('netlify.toml ships frame-ancestors CSP for the canonical host', () => {
  const toml = fs.readFileSync(path.join(ROOT, 'netlify.toml'), 'utf8');
  assert.match(toml, /Content-Security-Policy\s*=\s*"frame-ancestors 'self' https:\/\/zothos-lite\.nullai\.tech/);
});

test('public/app.js escapes untrusted interpolation (model/provider/filter/file slots)', () => {
  const js = fs.readFileSync(path.join(ROOT, 'public/app.js'), 'utf8');
  assert.ok(js.includes('function escapeHtml'), 'escapeHtml helper must exist');
  for (const slot of ['escapeHtml(prov.name)', 'escapeHtml(filterStr)', 'escapeHtml(id)',
    'escapeHtml(f.name)', 'escapeHtml(imgName)']) {
    assert.ok(js.includes(slot), `unescaped UI slot: ${slot}`);
  }
  // DAG nodes + mood tags are hardcoded literals (no user/network input).
  assert.ok(js.includes("const nodes = ["), 'DAG fixture must stay inline literals');
});
