#!/usr/bin/env node
// Zero-dependency benchmark and equivalence check for check-ui.mjs / check-changed.mjs.
//
//   node checks/bench.mjs                         time this version only
//   node checks/bench.mjs --old ../old/checks     also time an older checks/ directory and
//                                                 deepStrictEqual every inspect() result, then
//                                                 compare check-changed CLI output byte for byte
// Options: --rounds N (hot rounds, default 9)  --cold N (fresh processes, default 5)
//          --samples N (seeded mixed samples, default 300)  --seed N  --json FILE
// Hot = median of N in-process runs after warm-up. Cold = median of the first inspect()
// call in N fresh Node processes. No absolute time limits: compare the columns.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawnSync, execFileSync} from 'node:child_process';
import {fileURLToPath, pathToFileURL} from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const DOT = String.fromCharCode(0xb7);
const allow = reason => ['/*', 'ds-allow:', reason, '*/'].join(' ');
const tokensFile = path.join(here, '../tokens/tokens.json');

// ---- inputs -------------------------------------------------------------------------
const rows = (n, f) => Array.from({length: n}, (_, i) => f(i));
const bad = i => `.item${i} { color: #ffeedd; margin: 17px; }`;
const good = i => `.item${i} { color: var(--ds-color-text-1); margin: var(--ds-space-4); }`;
const cases = {};
for (const n of [200, 800, 1600, 3200]) {
  cases[`css-violations-${n}`] = {file: 'a.css', lines: n, src: rows(n, bad).join('\n')};
  cases[`css-clean-${n}`] = {file: 'a.css', lines: n, src: rows(n, good).join('\n')};
}
cases['long-line-violations-3200'] = {file: 'a.css', lines: 1, src: rows(3200, bad).join(' ')};
cases['long-line-clean-3200'] = {file: 'a.css', lines: 1, src: rows(3200, good).join(' ')};
cases['long-rule-3200-declarations'] = {file: 'a.css', lines: 1, src: '.a{' + rows(3200, i => `margin: ${i % 5 + 13}px;`).join(' ') + '}'};
cases['chinese-violations-3200'] = {file: 'a.css', lines: 3200, src: rows(3200, i => `/* 第${i}项 */ .项目${i} { color: #ffeedd; margin: 17px; }`).join('\n')};
cases['crlf-violations-3200'] = {file: 'a.css', lines: 3200, src: rows(3200, bad).join('\r\n')};
cases['ds-allow-every-4th-3200'] = {file: 'a.css', lines: 3200, src: rows(3200, i => bad(i) + (i % 4 ? '' : ' ' + allow('legacy ' + i))).join('\n')};
cases['html-mixed-3200'] = {file: 'a.html', lines: 3200, src: rows(3200, i => i % 2 ? `<p style="color:#ffeedd;margin:17px">第${i}项 ${DOT} 说明</p>` : `<script>const a${i} = 'A ${DOT} ${i}';</script>`).join('\n')};

// Seeded mixed samples (mulberry32), many syntaxes on purpose.
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const cssPool = [
  '.a { color: red; }', '.b{color:var(--ds-color-text-1);margin:0}', '#add-button { width: 13px }', '.w-12px{opacity:1}',
  '.c::before { content: "/* #abc 12px */"; }', '/* color: red; 12px */', '.d{border:1px solid var(--ds-color-line)}',
  '.e{border-inline-start:1px solid navy}', '.f{color:var(--ds-color-text-1, red)}', '@media (max-width: 640px) {', '}',
  '.g { .h { opacity: 1 } border: 2px solid }', '.i{border-radius:7px;font-weight:700;transition:opacity 150ms}',
  '.j{background:linear-gradient(red,blue)}', '.k{color:var(--ds-nope)}', `.l{color:red} ${allow('legacy')}`, allow('next line'),
  '.m{letter-spacing:-0.01em}', '.标题 { color: #ffeedd; margin: 17px; }', '/* 中文注释 */', '.n{', '  border:', '    var(--ds-size-thumb-inset)', '    solid tomato;', '}',
  `.o{background:url("data:image/svg+xml,%3Csvg fill='%23fff'/%3E")}`, '.p{transition-duration:0ms;animation:spin 1.5s}', '',
];
const jsPool = [`const a = 'A ${DOT} B';`, "const b = 'A \\u00B7 B';", '// comment ' + DOT, `/* ${DOT} */`, 'const u = "https://x.test//y";',
  `const t = \`\${a} ${DOT}\`;`, "const e = '\\\\u00b7';", 'const s = {color: "red"};', `const c = 'x'; ${allow('brand')}`, ''];
const htmlPool = [`<p>A ${DOT} B &middot; C</p>`, '<p style="color:red; width:13px">x</p>', "<i STYLE='border-radius:3px'></i>", '<p data-style="13px">',
  '<!-- <p style="color:red"> -->', '<style>', '.a{color:red}', '</style>', '<script>', `const a = 'A ${DOT} B';`, '</script>', `<!-- ${allow('html')} -->`, '<p>中文</p>', ''];
function samples(count, seed) {
  const r = rng(seed), pick = a => a[Math.floor(r() * a.length)], out = [];
  for (let i = 0; i < count; i++) {
    const kind = pick(['a.css', 'a.css', 'a.html', 'a.js', 'a.tsx']);
    const pool = kind.endsWith('css') ? cssPool : kind.endsWith('html') ? [...htmlPool, ...cssPool.slice(0, 6)] : jsPool;
    const n = 1 + Math.floor(r() * 120), eol = r() < 0.3 ? '\r\n' : '\n';
    out.push({file: kind, src: rows(n, () => pick(pool)).join(eol), config: r() < 0.2 ? {allowPx: [13, 17]} : {}});
  }
  return out;
}

// ---- helpers --------------------------------------------------------------------------
const args = process.argv.slice(2), opt = (name, dflt) => { const i = args.indexOf(name); return i < 0 ? dflt : args[i + 1]; };
const median = list => { const s = [...list].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
async function load(checksDir) {
  const mod = await import(pathToFileURL(path.join(checksDir, 'check-ui.mjs')).href);
  return mod;
}

// Child mode: one cold inspect() call, printed as JSON.
if (args[0] === '--child') {
  const [, checksDir, name] = args;
  const t0 = performance.now();
  const {inspect, tokenNames} = await load(checksDir);
  const tokens = new Set(tokenNames(JSON.parse(await fs.readFile(tokensFile, 'utf8'))));
  const c = cases[name], t1 = performance.now(), r = inspect(c.src, c.file, tokens, {}), t2 = performance.now();
  console.log(JSON.stringify({load: t1 - t0, first: t2 - t1, errors: r.errors.length}));
  process.exit(0);
}

const rounds = +opt('--rounds', 9), coldRuns = +opt('--cold', 5), sampleCount = +opt('--samples', 300), seed = +opt('--seed', 20261219);
const oldDir = opt('--old', null) && path.resolve(opt('--old'));
const impls = {new: here, ...(oldDir ? {old: oldDir} : {})};
const tokens = new Set((await load(here)).tokenNames(JSON.parse(await fs.readFile(tokensFile, 'utf8'))));

function hot(inspect, c) {
  for (let i = 0; i < 2; i++) inspect(c.src, c.file, tokens, {});
  const times = [];
  let r;
  for (let i = 0; i < rounds; i++) { const t = performance.now(); r = inspect(c.src, c.file, tokens, {}); times.push(performance.now() - t); }
  return {ms: median(times), errors: r.errors.length, exceptions: r.exceptions.length};
}
function cold(dir, name) {
  const times = [];
  for (let i = 0; i < coldRuns; i++) {
    const p = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--child', dir, name], {encoding: 'utf8'});
    if (p.status !== 0) throw Error(p.stderr);
    times.push(JSON.parse(p.stdout).first);
  }
  return median(times);
}

const report = {node: process.version, platform: `${os.platform()} ${os.arch()}`, cpus: os.cpus().length, rounds, coldRuns, seed, cases: [], equivalence: null, changed: null};
const mods = {};
for (const [k, dir] of Object.entries(impls)) mods[k] = await load(dir);

console.log(`Node ${process.version}, ${report.platform}, ${report.cpus} CPUs; hot = median of ${rounds}, cold = median of ${coldRuns} fresh processes (ms)\n`);
const head = ['case', 'lines', 'bytes', 'errors', 'exceptions', ...Object.keys(impls).flatMap(k => [`${k} cold`, `${k} hot`]), ...(oldDir ? ['hot old/new'] : [])];
console.log(`| ${head.join(' | ')} |\n|${head.map(() => ' --- ').join('|')}|`);
for (const [name, c] of Object.entries(cases)) {
  const row = {case: name, lines: c.lines, bytes: Buffer.byteLength(c.src)};
  for (const k of Object.keys(impls)) {
    const h = hot(mods[k].inspect, c);
    Object.assign(row, {errors: h.errors, exceptions: h.exceptions, [`${k}Hot`]: h.ms, [`${k}Cold`]: cold(impls[k], name)});
  }
  report.cases.push(row);
  const cells = [name, row.lines, row.bytes, row.errors, row.exceptions, ...Object.keys(impls).flatMap(k => [row[`${k}Cold`].toFixed(1), row[`${k}Hot`].toFixed(2)]),
    ...(oldDir ? [(row.oldHot / row.newHot).toFixed(1) + 'x'] : [])];
  console.log(`| ${cells.join(' | ')} |`);
}

if (oldDir) {
  // Full inspect() results must be identical for every input.
  const inputs = [...Object.values(cases).map(c => ({...c, config: {}})), ...samples(sampleCount, seed)];
  for (const f of ['bad.css', 'bad.html']) inputs.push({file: f, src: await fs.readFile(path.join(here, 'fixtures', f), 'utf8'), config: {}});
  let errors = 0, exceptions = 0;
  for (const c of inputs) {
    const a = mods.old.inspect(c.src, c.file, tokens, c.config), b = mods.new.inspect(c.src, c.file, tokens, c.config);
    assert.deepStrictEqual(b, a, `inspect differs for ${c.file}`);
    errors += b.errors.length; exceptions += b.exceptions.length;
  }
  report.equivalence = {inputs: inputs.length, errors, exceptions, identical: true};
  console.log(`\ninspect(): ${inputs.length} inputs (${Object.keys(cases).length} cases, ${sampleCount} samples with seed ${seed}, 2 fixtures) deepStrictEqual old = new; ${errors} errors, ${exceptions} exceptions compared`);

  // check-changed CLI: same stdout and exit code on a repository with many errors.
  const repo = await fs.mkdtemp(path.join(os.tmpdir(), 'ds-bench-'));
  try {
    const empty = path.join(repo, '..', path.basename(repo) + '.gitconfig');
    await fs.writeFile(empty, '');
    const env = {...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: empty, GIT_AUTHOR_NAME: 'b', GIT_AUTHOR_EMAIL: 'b@example.com', GIT_COMMITTER_NAME: 'b', GIT_COMMITTER_EMAIL: 'b@example.com'};
    delete env.GITHUB_STEP_SUMMARY;
    const git = (...a) => execFileSync('git', a, {cwd: repo, env, encoding: 'utf8'});
    git('init', '-q', '-b', 'main');
    const mixed = samples(40, seed + 1).filter(s => s.file === 'a.css').map(s => s.src.replace(/\r\n/g, '\n')).join('\n');
    await fs.writeFile(path.join(repo, 'big.css'), rows(1600, bad).join('\n') + '\n' + mixed + '\n');
    await fs.writeFile(path.join(repo, 'moved.css'), rows(800, bad).join('\n') + '\n');
    git('add', '-A'); git('commit', '-qm', 'base'); git('checkout', '-qb', 'feature');
    await fs.writeFile(path.join(repo, 'big.css'), rows(3200, bad).join('\n') + '\n' + mixed + '\n' + `.x{color:red} ${allow('new')}\n`);
    git('mv', 'moved.css', '中文 名.css');
    await fs.writeFile(path.join(repo, 'page.html'), cases['html-mixed-3200'].src);
    git('add', '-A'); git('commit', '-qm', 'change');
    const out = {}, times = {};
    for (const [k, dir] of Object.entries(impls)) {
      times[k] = [];
      for (let i = 0; i < Math.max(3, coldRuns); i++) {
        const t = performance.now(), p = spawnSync(process.execPath, [path.join(dir, 'check-changed.mjs'), '--base', 'main'], {cwd: repo, env, encoding: 'utf8', maxBuffer: 1 << 28});
        times[k].push(performance.now() - t);
        out[k] = {status: p.status, stdout: p.stdout, stderr: p.stderr};
      }
    }
    assert.deepStrictEqual(out.new, out.old, 'check-changed output differs');
    const summary = out.new.stdout.trim().split('\n').pop();
    report.changed = {summary, status: out.new.status, oldMs: median(times.old), newMs: median(times.new), identical: true};
    console.log(`check-changed CLI (whole process, median of ${times.new.length}): old ${median(times.old).toFixed(0)} ms, new ${median(times.new).toFixed(0)} ms; stdout and exit code ${out.new.status} identical`);
    console.log(`  ${summary}`);
  } finally {
    await fs.rm(repo, {recursive: true, force: true});
    await fs.rm(path.join(repo, '..', path.basename(repo) + '.gitconfig'), {force: true});
  }
}
if (opt('--json', null)) await fs.writeFile(opt('--json'), JSON.stringify(report, null, 1) + '\n');
