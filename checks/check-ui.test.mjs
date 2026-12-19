// Table-driven regression tests for check-ui.mjs. Run: node --test checks/check-ui.test.mjs
// Each case lists the expected problems as [rule, needle, nth]: the problem must be
// reported exactly at the nth occurrence of needle. Every case also runs with CRLF
// line endings and must report the same lines and columns.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {inspect, tokenNames} from './check-ui.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const tokens = new Set(tokenNames(JSON.parse(await fs.readFile(path.join(here, '../tokens/tokens.json'), 'utf8'))));
// Built at run time so that check-ui does not flag this file's own strings.
const DOT = String.fromCharCode(0xb7);
const allow = reason => ['/*', 'ds-allow:', reason, '*/'].join(' ');

function at(src, needle, nth = 0) {
  let i = -1;
  for (let k = 0; k <= nth; k++) { i = src.indexOf(needle, i + 1); if (i < 0) throw Error(`needle not found: ${needle}`); }
  const before = src.slice(0, i);
  return {line: before.split('\n').length, column: i - before.lastIndexOf('\n')};
}
const sort = list => [...list].sort((a, b) => a.line - b.line || a.column - b.column || a.rule.localeCompare(b.rule));
function check({src, file = 'a.css', expect = [], config = {}, allows = []}, eol) {
  const text = eol === '\r\n' ? src.replace(/\n/g, '\r\n') : src;
  const {errors, exceptions} = inspect(text, file, tokens, config);
  const got = sort(errors.map(({rule, line, column}) => ({rule, line, column})));
  const want = sort(expect.map(([rule, needle, nth]) => ({rule, ...at(text, needle, nth)})));
  assert.deepEqual(got, want);
  assert.deepEqual(exceptions.map(({line, reason}) => ({line, reason})), allows.map(([needle, reason]) => ({line: at(text, needle).line, reason})));
  for (const e of errors) assert.equal(e.file, file);
}

const cases = {
  // color-literal
  'color: tokens and keywords are legal': {src: '.a{color:var(--ds-color-text-1);background:transparent;border-color:currentColor;fill:none}'},
  'color: hex': {src: '.a {\n  background: #fafafa;\n}', expect: [['color-literal', '#fafafa']]},
  'color: rgb rgba hsl hsla': {src: '.a{color:rgb(0 0 0);border-color:RGBA(0,0,0,.1);fill:hsl(0 0% 0%);stroke:hsla(0,0%,0%,1)}',
    expect: [['color-literal', 'rgb('], ['color-literal', 'RGBA('], ['color-literal', 'hsl('], ['color-literal', 'hsla(']]},
  'color: named, any case, in colour properties': {src: '.a{color:Red;border-left:1px solid navy;--brand:tomato;outline-color:gold}',
    expect: [['color-literal', 'Red'], ['color-literal', 'navy'], ['color-literal', 'tomato'], ['color-literal', 'gold']]},
  'color: named words outside colour properties are legal': {src: '.a{grid-area:navy;animation-name:tomato;font-family:Linen}'},
  'color: words inside var names are legal': {src: '.a{color:var(--brand-red);background:var(--white)}'},
  'color: named colour after var() keeps its column and line': {src: '.a{border:var(--ds-size-thumb-inset) solid red}\n.b{border:\n  var(--ds-size-thumb-inset)\n  solid navy}',
    expect: [['color-literal', 'red'], ['color-literal', 'navy']]},
  'color: hex in var fallback': {src: '.a{color:var(--ds-color-text-1, #f00)}', expect: [['color-literal', '#f00']]},
  'color: named in var fallback': {src: '.a{color:var(--ds-color-text-1, red)}', expect: [['color-literal', 'red']]},
  'color: named in nested var fallback': {src: '.a{color:var(--ds-color-text-1, var(--x, blue))}', expect: [['color-literal', 'blue']]},
  'color: hex-like id selectors are not colours': {src: '#add-button{opacity:1}\n#fade, #cafe > a{opacity:1}\n#bad:hover{opacity:1}'},
  'color: hex in attribute selector is not a colour': {src: '[data-c="#fff"], a[href$="#abc"]{opacity:1}'},
  'color: data-URI SVG': {src: `.a{background:url("data:image/svg+xml,%3Csvg fill='%23fff'/%3E")}`, expect: [['color-literal', '%23fff']]},
  'color: other url() content is ignored': {src: '.a{background:url(img/#abc-12px.png)}'},
  'color: comments are ignored': {src: '/* color: red; #fff; 12px; linear-gradient( */ .a{opacity:1}'},
  'color: strings are ignored': {src: `.a::before{content:"#abc 12px red ${DOT} linear-gradient("}`},
  'color: a comment opener inside a string does not hide code': {src: '.a::before{content:"/*"}\n.b{color:red}\n/* x */',
    expect: [['color-literal', 'red']]},
  'color: braces and semicolons inside strings': {src: '.a::before{content:"};{"; color:red}', expect: [['color-literal', 'red']]},
  // raw-length
  'length: zero, strokes and tokens are legal': {src: '.a{margin:0;padding:0px;border:1px solid var(--ds-color-line);outline:1.5px solid;stroke-width:2px;box-shadow:0 0 0 1px var(--ds-color-line);width:var(--ds-size-icon);text-decoration-thickness:1px;border-top-width:2px}'},
  'length: raw values': {src: '.a{width:15px;margin:-3px;height:.5px;border:3px solid;min-width:1px;max-width:calc(100% - 12px)}',
    expect: [['raw-length', '15px'], ['raw-length', '-3px'], ['raw-length', '.5px'], ['raw-length', '3px', 1], ['raw-length', '1px'], ['raw-length', '12px']]},
  'length: px in class names is not a length': {src: '.w-12px, .icon-16px > .gap-4px{opacity:1}'},
  'length: stroke after a nested rule': {src: '.a{ .b{opacity:1} border:1px solid var(--ds-color-line) }'},
  'length: logical border strokes': {src: '.a{border-inline-start:1px solid var(--ds-color-line);border-block-end-width:2px;border-inline:1.5px solid}'},
  'color: logical border colours': {src: '.a{border-inline-start-color:red;border-block:1px solid navy}', expect: [['color-literal', 'red'], ['color-literal', 'navy']]},
  'length: logical border above stroke width': {src: '.a{border-inline-start:3px solid}', expect: [['raw-length', '3px']]},
  'length: media queries keep the length rule': {src: '@media (max-width: 640px){.a{opacity:1}}', expect: [['raw-length', '640px']]},
  'length: allowPx from config, either sign': {src: '.a{width:19px;margin:-19px;height:20px}', config: {allowPx: [19]}, expect: [['raw-length', '20px']]},
  // radius
  'radius: tokens, 0, 50% and inherit are legal': {src: '.a{border-radius:var(--ds-radius-panel);border-top-left-radius:0}.b{border-radius:50% !important}.c{border-radius:var(--ds-radius-control) var(--ds-radius-control) 0 0}.d{border-radius:inherit}'},
  'radius: raw values': {src: '.a{border-radius:9px}\n.b{border-bottom-right-radius:999px}',
    expect: [['radius', 'border-radius'], ['raw-length', '9px'], ['radius', 'border-bottom-right-radius'], ['raw-length', '999px']]},
  'radius: non-radius token': {src: '.a{border-radius:var(--ds-space-2)}', expect: [['radius', 'border-radius']]},
  // font
  'font: text tokens and weights 400/500 are legal': {src: '.a{font:var(--ds-text-ui);font-weight:500}.b{font-weight:400 !important;font-size:var(--ds-text-meta)}'},
  'font: raw values': {src: '.a{font-weight:600;font-size:13px;font:var(--ds-font-family)}',
    expect: [['font', 'font-weight'], ['font', 'font-size'], ['raw-length', '13px'], ['font', 'font:']]},
  'font: keywords are not text tokens': {src: 'button{font:inherit}\nth{font-weight:normal}', expect: [['font', 'font:'], ['font', 'font-weight']]},
  // duration
  'duration: tokens and zero are legal': {src: '.a{transition:opacity var(--ds-motion-fast) var(--ds-motion-ease);transition-delay:0s;animation-duration:0ms;animation-delay:.0s;animation-name:fade-2s}'},
  'duration: raw values, one per time': {src: '.a{transition:opacity 150ms}\n.b{animation:spin 1.5s infinite}\n.c{transition:a 1s,b 2s}',
    expect: [['duration', 'transition'], ['duration', 'animation'], ['duration', 'transition', 1], ['duration', 'transition', 1]]},
  // banned
  'banned: gradients, backdrop-filter and inset highlight': {src: '.a{background-image:linear-gradient(red,blue)}\n.b{mask:repeating-radial-gradient(circle,black)}\n.c{-webkit-backdrop-filter:blur(2px)}\n.d{box-shadow:inset 0 1px 0 var(--ds-color-line)}',
    expect: [['banned', 'linear-gradient'], ['banned', 'radial-gradient'], ['banned', 'backdrop-filter'], ['raw-length', '2px'], ['banned', 'inset']]},
  // tokens-only
  'tokens: known names, spaces and foreign vars are legal': {src: '.a{color:var( --ds-color-text-1 );width:var(--panel-w)}'},
  'tokens: unknown names, also in fallbacks and aliases': {src: '.a{color:var(--ds-does-not-exist)}\n.b{color:var(--ds-color-text-1, var(--ds-nope))}\n.c{color:var(--ds-ink)}',
    expect: [['tokens-only', 'var(--ds-does'], ['tokens-only', 'var(--ds-nope'], ['tokens-only', 'var(--ds-ink']]},
  // tracking (implemented in check-ui alongside the eight README rules)
  'tracking: negative letter-spacing': {src: '.a{letter-spacing:0}\n.b{letter-spacing:-0.01em}', expect: [['tracking', 'letter-spacing', 1]]},
  // several declarations on one line, Chinese text before them
  'same line: every declaration is checked': {src: '.a{color:red;width:13px;border-radius:7px;font-weight:700}',
    expect: [['color-literal', 'red'], ['raw-length', '13px'], ['radius', 'border-radius'], ['raw-length', '7px'], ['font', 'font-weight']]},
  'Chinese: comments, selectors and strings keep columns': {src: `/* 中文注释 */ .标题{color:red}\n.说明::after{content:"中文 ${DOT} 12px"}`, expect: [['color-literal', 'red']]},
  // middle-dot in JS
  'js: middle dot in strings and templates': {file: 'a.js', src: `const a = 'A ${DOT} B';\nconst b = \`\${a} ${DOT}\`;`, expect: [['middle-dot', DOT], ['middle-dot', DOT, 1]]},
  'js: comments and URLs are ignored': {file: 'a.mjs', src: `// A ${DOT} B\n/* ${DOT} */ const u = "https://example.com//x"; const c = 'A ${DOT} B';`, expect: [['middle-dot', DOT, 2]]},
  'js: escaped middle dots': {file: 'a.ts', src: "const a = 'A \\u00B7 B', b = \"\\xb7\", c = `\\u{0b7}`, d = '\\\\u00b7';",
    expect: [['middle-dot', '\\u00B7'], ['middle-dot', '\\xb7'], ['middle-dot', '\\u{0b7}']]},
  'js: styles are not inspected': {file: 'a.jsx', src: 'const s = {color: "red", width: "13px"};'},
  // HTML
  'html: text and entities': {file: 'a.html', src: `<p>A ${DOT} B</p>\n<p>A &middot; B &#183; C &#x00B7; D</p>`,
    expect: [['middle-dot', DOT], ['middle-dot', '&middot;'], ['middle-dot', '&#183;'], ['middle-dot', '&#x00B7;']]},
  'html: attributes are not text': {file: 'a.html', src: `<p title="A ${DOT} B">x</p>`},
  'html: style element': {file: 'a.html', src: '<STYLE media="all">\n.a { color: red; }\n</STYLE>', expect: [['color-literal', 'red']]},
  'html: style attributes': {file: 'a.htm', src: `<p>中文</p><p style="color:red; width:13px">x</p>\n<i STYLE='border-radius:3px'></i>`,
    expect: [['color-literal', 'red'], ['raw-length', '13px'], ['radius', 'border-radius'], ['raw-length', '3px', 1]]},
  'html: data-style is not a style attribute': {file: 'a.html', src: '<p data-style="13px red">x</p>'},
  'html: script strings': {file: 'a.html', src: `<script>\nconst label = 'Video ${DOT} MP4';\n</script>`, expect: [['middle-dot', DOT]]},
  'html: commented-out markup is ignored': {file: 'a.html', src: `<!-- <p style="color:red;width:13px"></p> -->\n<!-- <style>.a{color:red}</style> -->\n<!--\n<script>'${DOT}'</script>\n-->\n<p>ok</p>`},
  // ds-allow
  'allow: a quoted CSS example cannot suppress the next line': {
    src: `.a{content:"${allow('demo')}"}\n.b{color:#fed}`, expect: [['color-literal','#fed']]},
  'allow: strings in a legitimate reason are preserved': {
    src: `.a{color:red} ${allow('use "brand"')}`, allows: [['use "brand"','use "brand"']]},
  'allow: same line and previous line only': {src: `.a{color:red} ${allow('legacy')}\n${allow('next')}\n.b{color:red}\n.c{color:red}`,
    expect: [['color-literal', 'red', 2]], allows: [['legacy', 'legacy'], ['next', 'next']]},
  'allow: covers every problem on the line': {src: `.a{color:red;width:13px} ${allow('brand')}`, allows: [['brand', 'brand']]},
  'allow: in JS and HTML': {file: 'a.html', src: `<!-- ${allow('product name')} -->\n<p>A ${DOT} B</p>\n<script>const a = 'A ${DOT} B'; ${allow('kept')}</script>`,
    allows: [['product name', 'product name'], ['kept', 'kept']]},
};

for (const [name, c] of Object.entries(cases)) {
  test(name, () => { check(c, '\n'); check(c, '\r\n'); });
}

test('CLI output and exit code match inspect', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ds-check-ui-'));
  t.after(() => fs.rm(dir, {recursive: true, force: true}));
  const files = {
    'a.css': `.a {\n  color: red;\n  width: 13px; ${allow('legacy')}\n}\n`,
    'page.html': `<p>A ${DOT} B</p>\r\n<p style="color:red">x</p>\r\n`,
    'x.js': `const a = 'A ${DOT} B';\n`,
    'UPPER.CSS': '.a{color:blue}\n',
    'clean.css': '.a{color:var(--ds-color-text-1)}\n',
    'vendor/v.css': '.a{color:red}\n',
    'notes.md': 'color: red',
  };
  for (const [name, content] of Object.entries(files)) {
    await fs.mkdir(path.dirname(path.join(dir, name)), {recursive: true});
    await fs.writeFile(path.join(dir, name), content);
  }
  const config = path.join(dir, 'cfg.json');
  await fs.writeFile(config, JSON.stringify({ignore: ['vendor'], allowPx: [], tokens: path.join(here, '../tokens/tokens.json')}));
  const cli = spawnSync(process.execPath, [path.join(here, 'check-ui.mjs'), dir, '--config', config], {encoding: 'utf8'});
  assert.equal(cli.status, 1, cli.stderr);
  const want = [];
  let errors = 0, exceptions = 0, count = 0;
  for (const name of ['a.css', 'page.html', 'x.js', 'UPPER.CSS', 'clean.css']) {
    const full = path.join(dir, name), r = inspect(files[name], full, tokens, {allowPx: []});
    want.push(...r.errors.map(x => `${x.file}:${x.line}:${x.column} ${x.rule} ${x.message}`));
    want.push(...r.exceptions.map(x => `${x.file}:${x.line}:1 ds-allow ${x.reason}`));
    errors += r.errors.length; exceptions += r.exceptions.length; count++;
  }
  const lines = cli.stdout.trim().split('\n'), summary = lines.pop();
  assert.deepEqual([...lines].sort(), want.sort());
  assert.equal(summary, `Checked ${count} files; ${errors} errors; ${exceptions} exceptions`);
  assert.ok(errors >= 5 && exceptions === 1);
  const clean = spawnSync(process.execPath, [path.join(here, 'check-ui.mjs'), path.join(dir, 'clean.css'), '--config', config], {encoding: 'utf8'});
  assert.equal(clean.status, 0);
  assert.equal(clean.stdout.trim(), 'Checked 1 files; 0 errors; 0 exceptions');
  const usage = spawnSync(process.execPath, [path.join(here, 'check-ui.mjs')], {encoding: 'utf8'});
  assert.equal(usage.status, 1);
  assert.match(usage.stderr, /Usage/);
});
