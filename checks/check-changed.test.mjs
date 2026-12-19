// Isolated-repo tests for check-changed.mjs. Run: node --test checks/check-changed.test.mjs
// Each test builds a throwaway Git repo in the OS temp dir, commits a base on
// `main`, commits changes on `feature`, and runs the real CLI against it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const script = path.join(here, 'check-changed.mjs');
const tokensCss = path.join(here, '../tokens/tokens.css');
const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'ds-check-changed-'));
test.after(() => fs.rm(tmpRoot, {recursive: true, force: true}));

// Keep the user's and system Git config out of the tests (quotePath, diff.renames, ...).
const emptyConfig = path.join(tmpRoot, 'empty.gitconfig');
await fs.writeFile(emptyConfig, '');
const env = {...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: emptyConfig, HOME: tmpRoot,
  GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com'};
delete env.GITHUB_STEP_SUMMARY;

let n = 0;
function git(cwd, ...args) {
  const r = spawnSync('git', args, {cwd, env, encoding: 'utf8'});
  if (r.status !== 0) throw Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout;
}
async function write(repo, files) {
  for (const [name, content] of Object.entries(files)) {
    const full = path.join(repo, name);
    if (content === null) { await fs.rm(full, {force: true}); continue; }
    await fs.mkdir(path.dirname(full), {recursive: true});
    await fs.writeFile(full, content);
  }
}
// base files on main, then a callback that changes the tree on feature before commit.
async function repo(base, change) {
  const dir = path.join(tmpRoot, `r${n++}`);
  await fs.mkdir(dir);
  git(dir, 'init', '-q', '-b', 'main');
  await write(dir, {'README.txt': 'base\n', ...base});
  git(dir, 'add', '-A'); git(dir, 'commit', '-qm', 'base');
  git(dir, 'checkout', '-qb', 'feature');
  if (change) await change(dir);
  git(dir, 'add', '-A'); git(dir, 'commit', '-qm', 'change', '--allow-empty');
  return dir;
}
function run(cwd, ...args) {
  const r = spawnSync(process.execPath, [script, ...args], {cwd, env, encoding: 'utf8'});
  const m = r.stdout.match(/Checked (\d+) changed files against .*; (\d+) new errors; (\d+) new ds-allow exceptions/);
  return {status: r.status, stdout: r.stdout, stderr: r.stderr,
    files: m ? +m[1] : NaN, errors: m ? +m[2] : NaN, allows: m ? +m[3] : NaN};
}

const css = (...rules) => rules.join('\n') + '\n';
// Built at run time so check-ui does not read this file's own strings as exceptions.
const allow = ['/*', 'ds-allow:', 'legacy', '*/'].join(' ');
const filler = Array.from({length: 12}, (_, i) => `.k${i} { color: var(--ds-color-text-1); }`);

test('Chinese, space and newline file names', async () => {
  const names = ['中文/按钮 样式.css', 'with space.css', 'new\nline.css'];
  const dir = await repo({'中文/旧.css': css('.a { color: red; }')}, d => write(d, {
    ...Object.fromEntries(names.map(f => [f, css('.b { color: red; }')])),
    '中文/旧.css': css('.a { color: red; }', '.c { width: 15px; }'),
  }));
  const r = run(dir, '--base', 'main');
  assert.equal(r.status, 1, r.stderr);
  assert.equal(r.files, 4);
  assert.equal(r.errors, 4);
  assert.ok(r.stdout.includes('中文/按钮 样式.css:1:'), r.stdout);
  assert.ok(r.stdout.includes('中文/旧.css:2:'), r.stdout);
  assert.ok(r.stdout.includes('"new\\nline.css":1:'), 'control characters are shown quoted');
});

test('pure rename reports nothing; rename with edits reports only the edit', async () => {
  const old = css(...filler, '.a { color: red; }', '.b { width: 15px; }');
  const dir = await repo({'old.css': old, 'legacy/moved.css': old, 'b.css': old}, async d => {
    await fs.mkdir(path.join(d, 'src'));
    git(d, 'mv', 'old.css', 'renamed.css');
    git(d, 'mv', 'legacy/moved.css', 'src/moved.css');
    git(d, 'mv', 'b.css', 'b2.css');
    return write(d, {'b2.css': old + '.z { color: blue; }\n'});
  });
  const r = run(dir, '--base', 'main');
  assert.equal(r.errors, 1, r.stdout);
  assert.match(r.stdout, /^b2\.css:15:\d+ color-literal Named color blue$/m);
  assert.equal(r.status, 1);
  // Rename into the scope from outside it still uses the old file as baseline.
  const scoped = run(dir, '--base', 'main', 'src');
  assert.equal(scoped.files, 1, scoped.stdout);
  assert.equal(scoped.errors, 0, scoped.stdout);
  assert.equal(scoped.status, 0);
});

test('rename that changes extension compares both sides under the new name', async () => {
  // As .txt the base was never checked; as .html it has a middle dot. A rename alone adds nothing.
  const dir = await repo({'page.txt': '<p>A \u00b7 B</p>\n'}, d => { git(d, 'mv', 'page.txt', 'page.html'); });
  const r = run(dir, '--base', 'main');
  assert.equal(r.errors, 0, r.stdout);
});

test('new ds-allow with an existing reason is still reported', async () => {
  const dir = await repo({'a.css': css('.a { color: red; ' + allow + ' }')}, d => write(d, {
    'a.css': css('.a { color: red; ' + allow + ' }', '.b { color: blue; ' + allow + ' }',
      '.c { color: green; ' + allow + ' }'),
  }));
  const r = run(dir, '--base', 'main');
  assert.equal(r.errors, 0, r.stdout);
  assert.equal(r.allows, 2, r.stdout);
  assert.equal(r.status, 0);
  const unchanged = await repo({'a.css': css('.a { color: red; ' + allow + ' }')}, d => write(d, {
    'a.css': css('.z { color: var(--ds-color-text-1); }', '.a { color: red; ' + allow + ' }'),
  }));
  assert.equal(run(unchanged, '--base', 'main').allows, 0, 'moving an existing ds-allow is not new');
});

test('the same violation repeated counts each extra copy', async () => {
  const dir = await repo({'a.css': css('.a {', '  color: red;', '}')}, d => write(d, {
    'a.css': css('.a {', '  color: red;', '}', '.b {', '  color: red;', '}', '.c {', '  color: red;', '}', '.d { color: red; background: red; }'),
  }));
  const r = run(dir, '--base', 'main');
  assert.equal(r.errors, 4, r.stdout);
  assert.equal(r.status, 1);
});

test('HEAD is checked, not the working tree', async () => {
  const dir = await repo({'a.css': css('.a { color: var(--ds-color-text-1); }'), 'gone.css': css('.g {}')},
    d => write(d, {'a.css': css('.a { color: red; }'), 'clean.css': css('.c { color: var(--ds-color-text-1); }'), 'gone.css': css('.g { color: red; }')}));
  // Uncommitted edits: fix the committed violation, add a new one, delete a file.
  await write(dir, {'a.css': css('.a { color: var(--ds-color-text-1); }'), 'clean.css': css('.c { color: red; }'), 'gone.css': null});
  const r = run(dir, '--base', 'main');
  assert.equal(r.files, 3, r.stdout + r.stderr);
  assert.equal(r.errors, 2, r.stdout);
  assert.match(r.stdout, /^a\.css:1:/m);
  assert.match(r.stdout, /^gone\.css:1:/m);
  assert.doesNotMatch(r.stdout, /^clean\.css/m);
});

test('scope, subdirectory, ignore and skipped paths', async () => {
  const bad = css('.x { color: red; }');
  const dir = await repo({}, d => write(d, {
    'src/a.css': bad, 'src/deep/b.css': bad, 'other/c.css': bad, 'vendor/v.css': bad, 'gen/out.css': bad,
    'gen/keep.css': bad, 'app.min.js': 'const a="A \u00b7 B";\n', 'design-system/x.css': bad, 'notes.md': 'color: red',
  }));
  const all = run(dir, '--base', 'main');
  assert.equal(all.files, 6, all.stdout);
  const scoped = run(dir, '--base', 'main', 'src');
  assert.deepEqual([scoped.files, scoped.errors], [2, 2], scoped.stdout);
  const fromSub = run(path.join(dir, 'src'), '--base', 'main');
  assert.deepEqual([fromSub.files, fromSub.errors], [2, 2], fromSub.stdout + fromSub.stderr);
  assert.match(fromSub.stdout, /^src\/deep\/b\.css:1:/m, 'paths are repository-relative');
  const config = path.join(tmpRoot, `cfg${n++}.json`);
  await fs.writeFile(config, JSON.stringify({ignore: ['vendor', 'gen/out.css'], tokens: path.join(here, '../tokens/tokens.json')}));
  const ignored = run(dir, '--base', 'main', '--config', config);
  assert.deepEqual([ignored.files, ignored.errors], [4, 4], ignored.stdout);
  assert.doesNotMatch(ignored.stdout, /vendor|gen\/out|design-system|min\.js/);
});

test('invalid or unrelated base exits 2 with a message', async () => {
  const dir = await repo({}, d => write(d, {'a.css': css('.x { color: red; }')}));
  const bad = run(dir, '--base', 'does-not-exist');
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /does-not-exist/);
  assert.doesNotMatch(bad.stderr, /at .*check-changed\.mjs/, 'no stack trace');
  git(dir, 'checkout', '-q', '--orphan', 'lonely');
  git(dir, 'commit', '-qm', 'orphan');
  const unrelated = run(dir, '--base', 'main');
  assert.equal(unrelated.status, 2);
  assert.match(unrelated.stderr, /merge base/i);
  assert.equal(run(dir).status, 2, 'missing --base');
});

test('exact copy of generated tokens.css is skipped, edited copy is not', async () => {
  const generated = await fs.readFile(tokensCss, 'utf8');
  const dir = await repo({}, d => write(d, {'styles/tokens.css': generated}));
  const r = run(dir, '--base', 'main');
  assert.deepEqual([r.status, r.errors], [0, 0], r.stdout);
  const edited = await repo({}, d => write(d, {'styles/tokens.css': generated + '.x { color: red; }\n'}));
  const e = run(edited, '--base', 'main');
  assert.equal(e.status, 1);
  assert.ok(e.errors > 1, e.stdout);
  // Working-tree copy differs from the committed exact copy: HEAD decides.
  await write(dir, {'styles/tokens.css': generated + '.x { color: red; }\n'});
  assert.equal(run(dir, '--base', 'main').errors, 0);
});

test('batch boundaries preserve byte lengths, order, newlines, empty blobs and the CI summary', async () => {
  const files = {};
  for (let i=0;i<132;i++) files['样本 '+String(i).padStart(3,'0')+'.css'] = '/*é😀*/ .x{margin:'+ (i+3)+'px}';
  const dir = await repo({'a.css': '/* 内容 */', 'b.css':'', 'c.css': '/* 内容 */'}, d => write(d, {
    ...files, 'a.css':'', 'b.css':'/* 中文 */', 'c.css':'/* other */',
    'd\n.css':css('.z{color:blue; '+allow+'}'), 'empty.css':''
  }));
  const summary = path.join(dir, 'summary.md');
  const trace = path.join(dir, 'git.trace');
  const r = spawnSync(process.execPath, [script, '--base', 'main'], {
    cwd:dir, env:{...env, GITHUB_STEP_SUMMARY:summary, GIT_TRACE:trace}, encoding:'utf8'
  });
  assert.equal(r.status,1,r.stderr);
  assert.match(r.stdout,/Checked 137 changed files against main; 132 new errors; 1 new ds-allow exceptions/);
  assert.deepEqual(r.stdout.split('\n').filter(s=>s.startsWith('样本')).map(s=>s.split(':')[0]),Object.keys(files));
  const report = await fs.readFile(summary,'utf8');
  assert.match(report,/137 个改动文件，132 处新增问题，1 处新增 ds-allow/);
  assert.ok(report.includes('"d\\n.css":1'));
  assert.ok(report.includes('样本 131.css:1'));
  const calls = (await fs.readFile(trace,'utf8')).split('\n').filter(s=>s.includes('built-in: git cat-file'));
  assert.equal(calls.length,3);
  assert.ok(calls.every(line=>line.includes('--batch')));
});
