// Tests for token-integrity.mjs. Run: node --test checks/token-integrity.test.mjs
// The real tokens.json / tokens.css must pass; each injected fault (on an in-memory or
// temporary copy, never on the originals) must be reported with its code and position.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {checkTokens, deriveTokens, InputError} from './token-integrity.mjs';
import {tokenNames} from './check-ui.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const script = path.join(here, 'token-integrity.mjs');
const JSON_TEXT = await fs.readFile(path.join(here, '../tokens/tokens.json'), 'utf8');
const CSS_TEXT = await fs.readFile(path.join(here, '../tokens/tokens.css'), 'utf8');
const J = 'tokens/tokens.json', C = 'tokens/tokens.css';

// tokens.json is JSON.stringify(..., null, 1) output, so object edits keep its layout.
assert.equal(JSON.stringify(JSON.parse(JSON_TEXT), null, 1), JSON_TEXT);
const editJson = fn => { const o = JSON.parse(JSON_TEXT); fn(o); return JSON.stringify(o, null, 1); };
function replaceOnce(text, from, to) {
  const i = text.indexOf(from);
  assert.ok(i !== -1 && text.indexOf(from, i + 1) === -1, `expected exactly one ${JSON.stringify(from)}`);
  return text.slice(0, i) + to + text.slice(i + from.length);
}
function at(text, needle, nth = 0) {
  let i = -1;
  for (let k = 0; k <= nth; k++) { i = text.indexOf(needle, i + 1); assert.ok(i !== -1, `needle ${JSON.stringify(needle)}`); }
  const before = text.slice(0, i);
  return {line: before.split('\n').length, column: i - before.lastIndexOf('\n')};
}
const check = ({json = JSON_TEXT, css = CSS_TEXT} = {}) => checkTokens({json, css});
const errors = r => r.problems.filter(p => p.level === 'error');
const brief = list => list.map(p => `${p.file}:${p.line}:${p.column} ${p.level} ${p.code}`);
// Exactly these problems: [file, needle-in-that-file, code, level?, nth?]
function expectOnly(input, expected) {
  const r = check(input), text = {[J]: input.json ?? JSON_TEXT, [C]: input.css ?? CSS_TEXT};
  const want = expected.map(([file, needle, code, level = 'error', nth = 0]) => {
    const pos = needle === null ? {line: 1, column: 1} : at(text[file], needle, nth);
    return `${file}:${pos.line}:${pos.column} ${level} ${code}`;
  }).sort();
  assert.deepEqual(brief(r.problems).sort(), want, r.problems.map(p => `${p.code}: ${p.message}`).join('\n'));
  return r;
}

test('the real files pass; aliases and dark overrides are not duplicates', () => {
  const r = check();
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.stats, {tokens: 90, dark: 26, aliases: 11});
  // Same names as check-ui's own tokenNames(), which feeds the tokens-only rule.
  assert.deepEqual(deriveTokens(JSON_TEXT).tokens.map(t => t.name).sort(), [...tokenNames(JSON.parse(JSON_TEXT))].sort());
  const cli = spawnSync(process.execPath, [script], {encoding: 'utf8'});
  assert.equal(cli.status, 0, cli.stdout + cli.stderr);
  assert.equal(cli.stdout, 'Checked 90 tokens, 26 dark overrides, 11 aliases; 0 errors; 0 warnings\n');
});

test('typography and cubicBezier are derived independently', () => {
  const t = Object.fromEntries(deriveTokens(JSON_TEXT).tokens.map(x => [x.name, x]));
  assert.equal(t['--ds-text-ui-title'].value, '500 12px/16px var(--ds-font-family)');
  assert.equal(t['--ds-motion-ease-out'].value, 'cubic-bezier(0.23,1,0.32,1)');
  assert.equal(t['--ds-size-icon-stroke'].value, '1.5');
  assert.equal(t['--ds-z-toast'].value, '90');
  assert.equal(t['--ds-shadow-lift'].dark, 'none');
  assert.equal(t['--ds-radius-pill'].hasDark, undefined);
});

const cases = {
  'light value drift': () => {
    const css = replaceOnce(CSS_TEXT, '--ds-color-canvas:#F3F3F3;', '--ds-color-canvas:#F3F3F4;');
    expectOnly({css}, [[C, '#F3F3F4', 'value-drift']]);
  },
  'dark drift in the @media copy only': () => {
    const css = replaceOnce(CSS_TEXT, '    --ds-color-danger:#FF6B60;', '    --ds-color-danger:#FF6B61;');
    expectOnly({css}, [[C, '#FF6B61', 'value-drift']]);
  },
  'typography output drift': () => {
    const css = replaceOnce(CSS_TEXT, '--ds-text-ui:400 13px/16px', '--ds-text-ui:400 13px/18px');
    expectOnly({css}, [[C, '400 13px/18px', 'value-drift']]);
  },
  'typography source change': () => {
    const json = editJson(o => { o.text.body.$value.lineHeight = '24px'; });
    expectOnly({json}, [[C, '400 16px/26px', 'value-drift']]);
  },
  'cubicBezier source change': () => {
    const json = editJson(o => { o.motion.ease.$value = [0.25, 0, 0, 1]; });
    expectOnly({json}, [[C, 'cubic-bezier(0.2,0,0,1)', 'value-drift']]);
  },
  'dark source change hits both dark blocks': () => {
    const json = editJson(o => { o.color.canvas.$extensions.dark = '#000000'; });
    expectOnly({json}, [[C, '#0A0A0B', 'value-drift'], [C, '#0A0A0B', 'value-drift', 'error', 1]]);
  },
  'missing light declaration': () => {
    const css = replaceOnce(CSS_TEXT, '  --ds-space-3:6px;\n', '');
    const r = expectOnly({css}, [[C, ':root,[data-theme=light]{', 'missing-declaration']]);
    assert.match(r.problems[0].message, /--ds-space-3 from tokens\/tokens\.json:\d+:\d+ is missing/);
  },
  'missing dark override': () => {
    const css = replaceOnce(CSS_TEXT, '\n  --ds-color-scrim:rgba(0,0,0,.6);\n', '\n');
    expectOnly({css}, [[C, '[data-theme=dark]{', 'missing-declaration']]);
  },
  'stale extra token': () => {
    const css = replaceOnce(CSS_TEXT, ':root,[data-theme=light]{\n', ':root,[data-theme=light]{\n  --ds-color-old:#000;\n');
    expectOnly({css}, [[C, '--ds-color-old', 'extra-declaration']]);
  },
  'dark override of a token without $extensions.dark': () => {
    const css = replaceOnce(CSS_TEXT, '[data-theme=dark]{\n', '[data-theme=dark]{\n  --ds-radius-thumb:5px;\n');
    expectOnly({css}, [[C, '--ds-radius-thumb:5px', 'unexpected-override']]);
  },
  'dark extension removed from source': () => {
    const json = editJson(o => { delete o.color.scrim.$extensions; });
    expectOnly({json}, [[C, '--ds-color-scrim:rgba(0,0,0,.6)', 'unexpected-override'], [C, '--ds-color-scrim:rgba(0,0,0,.6)', 'unexpected-override', 'error', 1]]);
  },
  'duplicate declaration in one block': () => {
    const css = replaceOnce(CSS_TEXT, '  --ds-space-4:8px;\n', '  --ds-space-4:8px;\n  --ds-space-4:8px;\n');
    expectOnly({css}, [[C, '--ds-space-4:8px', 'duplicate-declaration', 'error', 1]]);
  },
  'duplicate and missing blocks': () => {
    expectOnly({css: CSS_TEXT + '[data-theme="dark"]{\n  --ds-color-canvas:#000;\n}\n'}, [[C, '[data-theme="dark"]{', 'duplicate-block']]);
    const media = CSS_TEXT.slice(CSS_TEXT.indexOf('@media'));
    expectOnly({css: replaceOnce(CSS_TEXT, media, '')}, [[C, null, 'missing-block']]);
  },
  'path flattening collision': () => {
    const json = editJson(o => { o.color.text = {1: {$type: 'color', $value: '#000000'}}; });
    const r = expectOnly({json}, [[J, '"1"', 'name-collision']]);
    assert.match(r.problems[0].message, /color\.text\.1 and color\.text-1 both become --ds-color-text-1/);
  },
  'duplicate JSON key': () => {
    const json = replaceOnce(JSON_TEXT, ' "color": {\n', ' "color": {\n  "canvas": {"$type": "color", "$value": "#000000"},\n');
    expectOnly({json}, [[J, '"canvas"', 'duplicate-key', 'error', 1]]);
  },
  'broken alias reference': () => {
    const css = replaceOnce(CSS_TEXT, '--ds-ink:var(--ds-color-text-1)', '--ds-ink:var(--ds-color-text-9)');
    const r = expectOnly({css}, [[C, 'var(--ds-color-text-9)', 'broken-reference']]);
    assert.match(r.problems[0].message, /not defined for light, dark, auto/);
  },
  'broken source reference (font.family removed)': () => {
    const json = editJson(o => { delete o.font.family; });
    const r = check({json});
    assert.equal(r.problems.filter(p => p.code === 'broken-reference' && p.file === J).length, 11);
    assert.deepEqual(brief(r.problems.filter(p => p.file === C)), [`${C}:${at(CSS_TEXT, '--ds-font-family:').line}:3 error extra-declaration`]);
  },
  'alias cycle': () => {
    let css = replaceOnce(CSS_TEXT, '--ds-canvas:var(--ds-color-canvas)', '--ds-canvas:var(--ds-surface)');
    css = replaceOnce(css, '--ds-surface:var(--ds-color-track)', '--ds-surface:var(--ds-canvas)');
    const r = expectOnly({css}, [[C, '--ds-canvas:', 'reference-cycle']]);
    assert.equal(r.problems[0].message, '--ds-canvas -> --ds-surface -> --ds-canvas (light, dark, auto)');
  },
  'alias redefining a token': () => {
    const css = replaceOnce(CSS_TEXT, '--ds-canvas:var(--ds-color-canvas);', '--ds-canvas:var(--ds-color-canvas);--ds-color-canvas:var(--ds-canvas);');
    const r = expectOnly({css}, [[C, '--ds-color-canvas:var(--ds-canvas)', 'alias-shadows-token'], [C, '--ds-canvas:var', 'reference-cycle']]);
    assert.match(r.problems.find(p => p.code === 'reference-cycle').message, /\(light\)$/);
  },
  'custom property in a block the build does not produce': () => {
    expectOnly({css: CSS_TEXT + '.card{--ds-color-canvas:red}\n'}, [[C, '--ds-color-canvas:red', 'unexpected-block']]);
  },
  'stray declaration and non-token declaration': () => {
    expectOnly({css: '--ds-x:1;\n' + CSS_TEXT}, [[C, '--ds-x:1', 'stray-declaration']]);
    const css = replaceOnce(CSS_TEXT, '  color-scheme:light;\n', '  color-scheme:light;\n  background:red;\n');
    expectOnly({css}, [[C, 'background:red', 'non-token-declaration', 'warning']]);
  },
  'unknown $type, bad cubicBezier, extra typography field': () => {
    expectOnly({json: editJson(o => { o.radius.thumb.$type = 'length'; })}, [[J, '"$value": "4px"', 'bad-value']]);
    expectOnly({json: editJson(o => { o.motion.ease.$value = [1.2, 0, 0, 1]; })}, [[J, '"$value": [\n    1.2', 'bad-value']]);
    expectOnly({json: editJson(o => { o.text.ui.$value.letterSpacing = '0'; })}, [[J, '"$value": {\n    "fontWeight": 400,\n    "fontSize": "13px",\n    "lineHeight": "16px",\n    "letterSpacing"', 'bad-value']]);
  },
  'invalid key and ignored values are reported': () => {
    const r = check({json: editJson(o => { o.color['a b'] = {$type: 'color', $value: '#000000'}; o.color.legacy = '#fff'; o.radius.thumb.inner = {$value: '1px'}; })});
    assert.deepEqual(r.problems.map(p => `${p.level} ${p.code}`).sort(), ['error invalid-name', 'error missing-declaration', 'warning nested-under-token', 'warning not-a-token']);
  },
  'legal: group $type inheritance': () => {
    const json = editJson(o => { o.radius = {$type: 'dimension', ...Object.fromEntries(Object.entries(o.radius).map(([k, v]) => { const {$type, ...rest} = v; return [k, rest]; }))}; });
    assert.ok(Object.values(JSON.parse(json).radius).every(v => typeof v !== 'object' || !('$type' in v)));
    assert.deepEqual(check({json}).problems, []);
  },
  'legal: equivalent selector spelling': () => {
    let css = replaceOnce(CSS_TEXT, ':root,[data-theme=light]{', '[data-theme="light"], :root {');
    css = replaceOnce(css, '[data-theme=dark]{', "[data-theme='dark'] {");
    assert.deepEqual(check({css}).problems, []);
  },
};
for (const [name, fn] of Object.entries(cases)) test(name, fn);

test('syntax errors throw with a position', () => {
  assert.throws(() => check({json: replaceOnce(JSON_TEXT, '"#F3F3F3",', '"#F3F3F3",,')}), e => e instanceof InputError && e.file === J && e.line === at(JSON_TEXT, '"#F3F3F3"').line);
  assert.throws(() => check({css: CSS_TEXT.replace(/}\n$/, '\n')}), e => e instanceof InputError && /Missing }/.test(e.message));
  assert.throws(() => check({css: CSS_TEXT + '/* open'}), e => e instanceof InputError && /Unclosed comment/.test(e.message));
  assert.throws(() => check({css: replaceOnce(CSS_TEXT, '  --ds-space-1:2px;\n', '  .x{}\n')}), e => e instanceof InputError && /Nested blocks/.test(e.message));
});

test('CLI: exit codes, relative paths, stable output', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ds-token-integrity-'));
  t.after(() => fs.rm(dir, {recursive: true, force: true}));
  await fs.mkdir(path.join(dir, 'tokens'));
  const write = (json, css) => Promise.all([fs.writeFile(path.join(dir, J), json), fs.writeFile(path.join(dir, C), css)]);
  const cli = (...args) => spawnSync(process.execPath, [script, '--tokens', J, '--css', C, ...args], {cwd: dir, encoding: 'utf8'});
  await write(JSON_TEXT, CSS_TEXT);
  assert.equal(cli().status, 0);
  let css = replaceOnce(CSS_TEXT, '--ds-color-canvas:#F3F3F3;', '--ds-color-canvas:#F3F3F4;');
  css = replaceOnce(css, '  --ds-space-3:6px;\n', '');
  await write(JSON_TEXT, css);
  const first = cli(), second = cli();
  assert.equal(first.status, 1);
  assert.equal(first.stdout, second.stdout, 'identical output on repeated runs');
  const lines = first.stdout.trim().split('\n');
  assert.equal(lines.length, 3);
  assert.equal(lines[0], `${C}:5:1 error missing-declaration --ds-space-3 from ${J}:${at(JSON_TEXT, '"3"').line}:${at(JSON_TEXT, '"3"').column} is missing in :root,[data-theme=light]`);
  assert.match(lines[1], new RegExp(`^${C}:${at(css, '#F3F3F4').line}:${at(css, '#F3F3F4').column} error value-drift --ds-color-canvas is "#F3F3F4", tokens.json derives "#F3F3F3"`));
  assert.equal(lines[2], 'Checked 90 tokens, 26 dark overrides, 11 aliases; 2 errors; 0 warnings');
  await write(editJson(o => { o.color.legacy = '#fff'; }), CSS_TEXT);
  assert.equal(cli().status, 0, 'warnings alone do not fail');
  await write(JSON_TEXT + ',', CSS_TEXT);
  const bad = cli();
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /^tokens\/tokens\.json:\d+:\d+ syntax /);
  assert.equal(spawnSync(process.execPath, [script, '--tokens', 'nope.json'], {cwd: dir, encoding: 'utf8'}).status, 2);
  assert.equal(spawnSync(process.execPath, [script, '--bogus'], {cwd: dir, encoding: 'utf8'}).status, 2);
  // The originals were never touched.
  assert.equal(await fs.readFile(path.join(here, '../tokens/tokens.css'), 'utf8'), CSS_TEXT);
  assert.equal(await fs.readFile(path.join(here, '../tokens/tokens.json'), 'utf8'), JSON_TEXT);
});
