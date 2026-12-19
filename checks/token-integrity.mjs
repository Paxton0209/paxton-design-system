#!/usr/bin/env node
// Token integrity: derives every CSS custom property from tokens/tokens.json on its own
// and checks tokens/tokens.css against it. Read-only; uses Node built-ins only.
//
//   node checks/token-integrity.mjs [--tokens FILE] [--css FILE]
//
// Derivation (inferred from the generated file; build-tokens.mjs is not in this repo):
//   name         --ds- + the JSON path joined with "-" ($-prefixed keys are metadata)
//   $type        own $type, else the nearest group $type (DTCG inheritance)
//   typography   {fontWeight,fontSize,lineHeight} -> "W S/L var(--ds-font-family)"
//   cubicBezier  [x1,y1,x2,y2]                     -> "cubic-bezier(x1,y1,x2,y2)"
//   other        strings verbatim, numbers as String(n)
//   dark         $extensions.dark, formatted the same way, is declared in both
//                [data-theme=dark] and @media (prefers-color-scheme:dark) :root:not([data-theme]);
//                tokens without it are not redeclared there and inherit the light value.
// Compatibility aliases live in :root,[data-theme]. They have no source in tokens.json, so
// only their integrity is checked: no clash with a token name, references resolve, no cycles.
//
// Output: "file:line:column level code message", sorted by file, line, column.
// Exit codes: 0 no errors (warnings allowed), 1 integrity errors, 2 usage, I/O or syntax error.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export class InputError extends Error {
  constructor(file, line, column, message) { super(message); Object.assign(this, {file, line, column}); }
}

function locator(text) {
  const starts = [0];
  for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) starts.push(i + 1);
  return index => {
    let lo = 0, hi = starts.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= index) lo = mid; else hi = mid - 1; }
    return {line: lo + 1, column: index - starts[lo] + 1};
  };
}

// ---- JSON with positions and duplicate keys (JSON.parse keeps the last one silently) ----
function parseJson(text, file) {
  const at = locator(text), duplicates = [];
  let i = 0;
  const fail = (message, pos = i) => { const {line, column} = at(Math.min(pos, text.length)); throw new InputError(file, line, column, message); };
  const ws = () => { while (i < text.length && ' \t\n\r'.includes(text[i])) i++; };
  const string = () => {
    const start = i++;
    while (i < text.length && text[i] !== '"') { if (text.charCodeAt(i) < 0x20) fail('Control character in string'); i += text[i] === '\\' ? 2 : 1; }
    if (i >= text.length) fail('Unterminated string', start);
    i++;
    try { return JSON.parse(text.slice(start, i)); } catch { return fail('Invalid escape in string', start); }
  };
  const value = () => {
    ws();
    const start = i, c = text[i];
    if (c === '{') {
      i++;
      const node = {kind: 'object', pos: start, entries: []}, seen = new Map();
      ws();
      if (text[i] === '}') { i++; return node; }
      for (;;) {
        ws();
        if (text[i] !== '"') fail('Expected a property name');
        const pos = i, key = string();
        ws();
        if (text[i] !== ':') fail("Expected ':'");
        i++;
        const v = value();
        if (seen.has(key)) duplicates.push({key, pos, first: seen.get(key)});
        seen.set(key, pos);
        node.entries.push({key, pos, value: v});
        ws();
        if (text[i] === ',') { i++; continue; }
        if (text[i] === '}') { i++; return node; }
        fail("Expected ',' or '}'");
      }
    }
    if (c === '[') {
      i++;
      const node = {kind: 'array', pos: start, items: []};
      ws();
      if (text[i] === ']') { i++; return node; }
      for (;;) {
        node.items.push(value());
        ws();
        if (text[i] === ',') { i++; continue; }
        if (text[i] === ']') { i++; return node; }
        fail("Expected ',' or ']'");
      }
    }
    if (c === '"') return {kind: 'value', pos: start, value: string()};
    const m = /^(?:-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)/.exec(text.slice(i, i + 400));
    if (!m) fail(i >= text.length ? 'Unexpected end of JSON' : 'Unexpected token');
    i += m[0].length;
    return {kind: 'value', pos: start, value: JSON.parse(m[0])};
  };
  const root = value();
  ws();
  if (i < text.length) fail('Unexpected data after the JSON value');
  if (root.kind !== 'object') fail('tokens.json must be an object', root.pos);
  return {root, duplicates, at};
}
// Plain value with JSON.parse semantics (last duplicate key wins).
const plain = node => node.kind === 'object' ? Object.fromEntries(node.entries.map(e => [e.key, plain(e.value)]))
  : node.kind === 'array' ? node.items.map(plain) : node.value;
// Last entry per key, in first-appearance order.
function entries(node) { const map = new Map(); for (const e of node.entries) { map.delete(e.key); map.set(e.key, e); } return [...map.values()]; }

// ---- derivation ---------------------------------------------------------------------------
const TYPES = new Set(['color', 'shadow', 'dimension', 'number', 'fontFamily', 'string', 'typography', 'duration', 'cubicBezier']);
const STRING_TYPES = new Set(['color', 'shadow', 'dimension', 'fontFamily', 'string', 'duration']);
const TYPO_FIELDS = ['fontWeight', 'fontSize', 'lineHeight'];
function format(type, value) {
  if (type !== undefined && !TYPES.has(type)) throw Error(`unknown $type "${type}"; no rule to derive its CSS value`);
  if (type === 'typography') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('typography $value must be an object');
    const extra = Object.keys(value).filter(k => !TYPO_FIELDS.includes(k));
    if (extra.length) throw Error(`typography field ${extra.join(', ')} has no known CSS output`);
    for (const k of TYPO_FIELDS) if (!['string', 'number'].includes(typeof value[k]) || value[k] === '') throw Error(`typography ${k} is missing or not a string/number`);
    return `${value.fontWeight} ${value.fontSize}/${value.lineHeight} var(--ds-font-family)`;
  }
  if (type === 'cubicBezier') {
    if (!Array.isArray(value) || value.length !== 4 || !value.every(n => typeof n === 'number' && Number.isFinite(n))) throw Error('cubicBezier $value must be 4 numbers');
    if (value[0] < 0 || value[0] > 1 || value[2] < 0 || value[2] > 1) throw Error('cubicBezier x1 and x2 must be within 0..1 (CSS cubic-bezier())');
    return `cubic-bezier(${value.join(',')})`;
  }
  if (type === 'number' && (typeof value !== 'number' || !Number.isFinite(value))) throw Error('number $value must be a finite number');
  if (STRING_TYPES.has(type) && typeof value !== 'string') throw Error(`${type} $value must be a string`);
  if (typeof value === 'string') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  throw Error(`cannot derive a CSS value from ${JSON.stringify(value)}`);
}
const refs = value => [...value.matchAll(/var\(\s*(--[\w-]+)\s*(,)?/g)].map(m => ({name: m[1], fallback: !!m[2]}));
const NAME_KEY = /^[A-Za-z0-9_\-\u0080-\uFFFF]+$/;

export function deriveTokens(jsonText, file = 'tokens/tokens.json') {
  const {root, duplicates, at} = parseJson(jsonText, file);
  const problems = [], tokens = [];
  const report = (pos, level, code, message) => problems.push({file, ...at(pos), level, code, message});
  const where = pos => { const {line, column} = at(pos); return `${file}:${line}:${column}`; };
  for (const d of duplicates) report(d.pos, 'error', 'duplicate-key', `"${d.key}" appears again in the same object (first at ${where(d.first)}); JSON.parse keeps only the last one`);
  (function walk(node, keys, inherited) {
    const own = entries(node).find(e => e.key === '$type');
    const type = own ? plain(own.value) : inherited;
    for (const e of entries(node)) {
      if (e.key.startsWith('$')) continue;
      if (!NAME_KEY.test(e.key)) report(e.pos, 'error', 'invalid-name', `"${e.key}" cannot appear unescaped in a CSS custom property name`);
      if (e.value.kind !== 'object') { report(e.pos, 'warning', 'not-a-token', `"${[...keys, e.key].join('.')}" has no $value and is not emitted`); continue; }
      const fields = new Map(entries(e.value).map(f => [f.key, f]));
      if (!fields.has('$value')) { walk(e.value, [...keys, e.key], type); continue; }
      const tokenPath = [...keys, e.key], t = fields.get('$type') ? plain(fields.get('$type').value) : type;
      const token = {name: '--ds-' + tokenPath.join('-'), path: tokenPath.join('.'), pos: e.pos, type: t};
      for (const f of fields.values()) if (!f.key.startsWith('$')) report(f.pos, 'warning', 'nested-under-token', `"${f.key}" sits inside token ${token.path} and is not emitted`);
      try { token.value = format(t, plain(fields.get('$value').value)); } catch (err) { report(fields.get('$value').pos, 'error', 'bad-value', `${token.path}: ${err.message}`); }
      const ext = fields.get('$extensions');
      const dark = ext && ext.value.kind === 'object' && entries(ext.value).find(x => x.key === 'dark');
      if (dark) { token.hasDark = true; try { token.dark = format(t, plain(dark.value)); } catch (err) { report(dark.pos, 'error', 'bad-value', `${token.path} dark: ${err.message}`); } }
      tokens.push(token);
    }
  })(root, [], undefined);
  // Different paths that flatten to the same name.
  const byName = new Map();
  for (const t of tokens) {
    if (byName.has(t.name)) report(t.pos, 'error', 'name-collision', `${t.path} and ${byName.get(t.name).path} both become ${t.name} (first at ${where(byName.get(t.name).pos)})`);
    else byName.set(t.name, t);
  }
  // References inside derived values must point at derived tokens; no cycles.
  const light = new Map([...byName].filter(([, t]) => t.value !== undefined).map(([n, t]) => [n, {value: t.value, pos: t.pos, token: t}]));
  const dark = new Map(light);
  for (const [n, t] of byName) if (t.dark !== undefined) dark.set(n, {value: t.dark, pos: t.pos, token: t, isDark: true});
  for (const [ctx, map] of [['light', light], ['dark', dark]]) {
    for (const [n, d] of map) {
      if (ctx === 'dark' && !d.isDark) continue;
      for (const r of refs(d.value)) if (!byName.has(r.name)) report(d.pos, r.fallback ? 'warning' : 'error', 'broken-reference', `${n}${d.isDark ? ' (dark)' : ''} uses var(${r.name}), which tokens.json does not define`);
    }
  }
  for (const c of cycles([['light', light], ['dark', dark]])) report(c.at.pos, 'error', 'reference-cycle', `${c.names.join(' -> ')} (${c.contexts.join(', ')})`);
  return {tokens: [...byName.values()], problems};
}

// Cycles across several name->declaration maps; each cycle reported once, at its first name.
function cycles(contexts) {
  const found = new Map();
  for (const [ctx, map] of contexts) {
    const state = new Map(), stack = [];
    const visit = n => {
      state.set(n, 1); stack.push(n);
      for (const r of refs(map.get(n).value)) {
        if (!map.has(r.name)) continue;
        if (state.get(r.name) === 1) {
          const loop = stack.slice(stack.indexOf(r.name)), start = loop.indexOf([...loop].sort()[0]);
          const names = [...loop.slice(start), ...loop.slice(0, start)], key = names.join(' ');
          if (!found.has(key)) found.set(key, {names: [...names, names[0]], at: map.get(names[0]), contexts: []});
          if (!found.get(key).contexts.includes(ctx)) found.get(key).contexts.push(ctx);
        } else if (!state.has(r.name)) visit(r.name);
      }
      stack.pop(); state.set(n, 2);
    };
    for (const n of [...map.keys()].sort()) if (!state.has(n)) visit(n);
  }
  return [...found.values()];
}

// ---- CSS: rules, at-rules and declarations with positions (no nesting inside rules) --------
function parseCss(text, file) {
  const at = locator(text);
  const fail = (message, pos) => { const {line, column} = at(Math.min(pos, text.length)); throw new InputError(file, line, column, message); };
  // Comments become spaces (offsets kept); strings stay. A comment without */ is a syntax error.
  const clean = text.replace(/\/\*[\s\S]*?\*\/|\/\*[\s\S]*$|("|')(?:\\[\s\S]|(?!\1)[^\\\n])*\1/g, (m, q, offset) => {
    if (q) return m;
    if (!m.endsWith('*/') || m.length < 4) fail('Unclosed comment', offset);
    return m.replace(/[^\n]/g, ' ');
  });
  let i = 0;
  const skip = () => { while (i < clean.length && /\s/.test(clean[i])) i++; };
  // Advance to the first of `stops` outside strings and parentheses.
  const scan = stops => {
    let depth = 0;
    while (i < clean.length) {
      const c = clean[i];
      if (c === '"' || c === "'") { const end = clean.indexOf(c, i + 1); if (end === -1) fail('Unterminated string', i); i = end + 1; continue; }
      if (c === '(') depth++;
      else if (c === ')') depth = Math.max(0, depth - 1);
      else if (depth === 0 && stops.includes(c)) return c;
      i++;
    }
    return '';
  };
  const declarations = () => {
    const decls = [];
    for (;;) {
      skip();
      if (i >= clean.length) fail('Missing }', i);
      if (clean[i] === '}') { i++; return decls; }
      const start = i, stop = scan([';', '}', '{']);
      if (stop === '{') fail('Nested blocks inside a rule are not supported', i);
      if (!stop) fail('Missing }', start);
      const seg = clean.slice(start, i);
      if (stop === ';') i++;
      if (!seg.trim()) continue;
      const colon = seg.indexOf(':');
      if (colon === -1) fail('Expected a declaration', start);
      const name = seg.slice(0, colon).trim(), raw = seg.slice(colon + 1);
      decls.push({name, value: raw.trim(), pos: start, valuePos: start + colon + 1 + (raw.length - raw.trimStart().length)});
    }
  };
  const items = (inBlock) => {
    const list = [];
    for (;;) {
      skip();
      if (i >= clean.length) { if (inBlock) fail('Missing }', i); return list; }
      if (clean[i] === '}') { if (!inBlock) fail('Unexpected }', i); i++; return list; }
      const start = i, stop = scan([';', '{', '}']), prelude = clean.slice(start, i).trim();
      if (stop === ';') { i++; list.push({kind: 'statement', text: prelude, pos: start}); continue; }
      if (stop !== '{') fail(`Expected { after "${prelude.slice(0, 40)}"`, start);
      i++;
      if (prelude.startsWith('@')) list.push({kind: 'at', prelude, pos: start, children: items(true)});
      else list.push({kind: 'rule', selector: prelude, pos: start, decls: declarations()});
    }
  };
  return {items: items(false), at};
}

const normSelector = s => s.split(/,(?![^()]*\))/).map(x => x.replace(/\s+/g, '').replace(/=(["'])([^"']*)\1\]/g, '=$2]')).sort().join(',');
const ROLES = {':root,[data-theme=light]': 'light', ':root,[data-theme]': 'alias', '[data-theme=dark]': 'dark'};
const BLOCK_LABEL = {light: ':root,[data-theme=light]', alias: ':root,[data-theme]', dark: '[data-theme=dark]', auto: '@media (prefers-color-scheme:dark) :root:not([data-theme])'};

export function checkTokens({json, css, jsonFile = 'tokens/tokens.json', cssFile = 'tokens/tokens.css'}) {
  const derived = deriveTokens(json, jsonFile), problems = [...derived.problems];
  const {items, at} = parseCss(css, cssFile);
  const jsonAt = locator(json), src = pos => { const {line, column} = jsonAt(pos); return `${jsonFile}:${line}:${column}`; };
  const report = (pos, level, code, message) => problems.push({file: cssFile, ...at(pos), level, code, message});
  const tokens = new Map(derived.tokens.map(t => [t.name, t]));

  // Assign each block a role.
  const blocks = {light: [], alias: [], dark: [], auto: []};
  const unknown = rule => { for (const d of rule.decls) if (d.name.startsWith('--ds-')) report(d.pos, 'error', 'unexpected-block', `${d.name} is declared in "${rule.selector}", which the token build does not produce`); };
  for (const item of items) {
    if (item.kind === 'statement') { if (!item.text.startsWith('@')) report(item.pos, 'error', 'stray-declaration', `"${item.text}" is outside any rule`); continue; }
    if (item.kind === 'rule') { const role = ROLES[normSelector(item.selector)]; if (role) blocks[role].push(item); else unknown(item); continue; }
    const dark = item.prelude.replace(/\s+/g, '') === '@media(prefers-color-scheme:dark)';
    for (const child of item.children) {
      if (child.kind === 'rule' && dark && normSelector(child.selector) === ':root:not([data-theme])') blocks.auto.push(child);
      else if (child.kind === 'rule') unknown(child);
      else if (child.kind === 'at') for (const r of child.children) if (r.kind === 'rule') unknown(r);
    }
  }
  const block = {};
  for (const role of Object.keys(blocks)) {
    if (!blocks[role].length) { problems.push({file: cssFile, line: 1, column: 1, level: 'error', code: 'missing-block', message: `${BLOCK_LABEL[role]} block is missing`}); continue; }
    block[role] = blocks[role][0];
    for (const extra of blocks[role].slice(1)) report(extra.pos, 'error', 'duplicate-block', `${BLOCK_LABEL[role]} appears again (first at line ${at(block[role].pos).line}); its declarations are not checked`);
  }

  // Declarations per block: duplicates, expected set and values.
  const declared = {};
  for (const [role, rule] of Object.entries(block)) {
    const seen = new Map();
    declared[role] = new Map();
    for (const d of rule.decls) {
      if (seen.has(d.name)) { report(d.pos, 'error', 'duplicate-declaration', `${d.name} is declared again in ${BLOCK_LABEL[role]} (first at line ${at(seen.get(d.name).pos).line}); only the last one applies`); continue; }
      seen.set(d.name, d);
      if (!d.name.startsWith('--')) { if (d.name !== 'color-scheme') report(d.pos, 'warning', 'non-token-declaration', `${d.name} in ${BLOCK_LABEL[role]} is not a custom property`); continue; }
      declared[role].set(d.name, d);
      const t = tokens.get(d.name);
      if (role === 'alias') { if (t) report(d.pos, 'error', 'alias-shadows-token', `${d.name} is a token (${src(t.pos)}) and must not be redefined as an alias`); continue; }
      if (!t) { report(d.pos, 'error', 'extra-declaration', `${d.name} is not derived from tokens.json`); continue; }
      const dark = role === 'dark' || role === 'auto';
      if (dark && !t.hasDark) { report(d.pos, 'error', 'unexpected-override', `${d.name} has no $extensions.dark (${src(t.pos)}); the dark theme should inherit the light value`); continue; }
      const want = dark ? t.dark : t.value;
      if (want !== undefined && d.value !== want) report(d.valuePos, 'error', 'value-drift', `${d.name} is ${JSON.stringify(d.value)}, tokens.json derives ${JSON.stringify(want)} (${src(t.pos)})`);
    }
    if (role === 'alias') continue;
    for (const t of tokens.values()) {
      if ((role === 'light' || t.hasDark) && !declared[role].has(t.name)) report(rule.pos, 'error', 'missing-declaration', `${t.name}${role === 'light' ? '' : ' (dark)'} from ${src(t.pos)} is missing in ${BLOCK_LABEL[role]}`);
    }
  }

  // References and cycles in the CSS, per theme context (later blocks override earlier ones).
  const merge = (...roles) => { const m = new Map(); for (const r of roles) for (const [n, d] of declared[r] || []) m.set(n, d); return m; };
  const contexts = {light: merge('light', 'alias'), dark: merge('light', 'alias', 'dark'), auto: merge('light', 'alias', 'auto')};
  const usedIn = {light: ['light'], alias: ['light', 'dark', 'auto'], dark: ['dark'], auto: ['auto']};
  for (const [role, decls] of Object.entries(declared)) {
    for (const d of decls.values()) {
      for (const r of refs(d.value)) {
        const missing = usedIn[role].filter(ctx => !contexts[ctx].has(r.name));
        if (missing.length) report(d.valuePos, r.fallback ? 'warning' : 'error', 'broken-reference', `${d.name} uses var(${r.name}), which is not defined for ${missing.join(', ')}`);
      }
    }
  }
  for (const c of cycles(Object.entries(contexts))) report(c.at.pos, 'error', 'reference-cycle', `${c.names.join(' -> ')} (${c.contexts.join(', ')})`);

  problems.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.column - b.column || a.code.localeCompare(b.code) || a.message.localeCompare(b.message));
  const stats = {tokens: tokens.size, dark: derived.tokens.filter(t => t.hasDark).length, aliases: declared.alias ? declared.alias.size : 0};
  return {problems, stats};
}

export async function run(args) {
  const here = path.dirname(fileURLToPath(import.meta.url));
  let jsonPath = path.join(here, '../tokens/tokens.json'), cssPath = path.join(here, '../tokens/tokens.css');
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--tokens' && args[i + 1]) jsonPath = path.resolve(args[++i]);
    else if (args[i] === '--css' && args[i + 1]) cssPath = path.resolve(args[++i]);
    else { console.error('Usage: node checks/token-integrity.mjs [--tokens tokens.json] [--css tokens.css]'); return 2; }
  }
  const show = p => path.relative(process.cwd(), p) || p;
  let json, css;
  try { [json, css] = await Promise.all([fs.readFile(jsonPath, 'utf8'), fs.readFile(cssPath, 'utf8')]); } catch (e) { console.error(`Cannot read ${e.path ? show(e.path) : 'input'}: ${e.code || e.message}`); return 2; }
  try {
    const {problems, stats} = checkTokens({json, css, jsonFile: show(jsonPath), cssFile: show(cssPath)});
    for (const p of problems) console.log(`${p.file}:${p.line}:${p.column} ${p.level} ${p.code} ${p.message}`);
    const errors = problems.filter(p => p.level === 'error').length;
    console.log(`Checked ${stats.tokens} tokens, ${stats.dark} dark overrides, ${stats.aliases} aliases; ${errors} errors; ${problems.length - errors} warnings`);
    return errors ? 1 : 0;
  } catch (e) {
    if (e instanceof InputError) { console.error(`${e.file}:${e.line}:${e.column} syntax ${e.message}`); return 2; }
    throw e;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await run(process.argv.slice(2));
