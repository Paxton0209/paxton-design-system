#!/usr/bin/env node
// Diff-aware check-ui: reports only the problems a change ADDS.
// Each changed file is inspected twice — at the merge base and at HEAD, both read
// from committed Git objects (the working tree is never read) — and an error
// counts as new when its rule + message + line text occurs more often at HEAD
// than at base. Existing key-page values that predate the design system
// therefore do not fail a PR, but any new raw value, colour or middle dot does.
// A ds-allow counts as new the same way, by reason + line text.
//
// Renames: detected with git's default similarity (-M, 50%). A renamed file is
// compared against its old path's content at the merge base, and both sides are
// inspected under the new name, so a pure rename adds nothing and a rename with
// edits reports only the edits. Below the threshold, and for copies, the file
// counts as new and every problem in it is reported.
//
// Usage (from the product repo root):
//   node design-system/checks/check-changed.mjs --base origin/main [--config FILE] [path ...]
// Paths limit which changed files are checked (default: whole repo).
// Skip bundles, the design-system/ submodule, and exact copies of its generated tokens.css.
// Exit codes: 0 no new errors, 1 new errors, 2 usage error or unusable base.
import fs from 'node:fs/promises';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {inspect,tokenNames} from './check-ui.mjs';

const here=path.dirname(fileURLToPath(import.meta.url));
const args=process.argv.slice(2);let base='',configPath=path.join(here,'ds-check.json');const scopes=[];
for(let i=0;i<args.length;i++){const a=args[i];if(a==='--base')base=args[++i];else if(a==='--config')configPath=path.resolve(args[++i]);else scopes.push(a);}
if(!base){console.error('Usage: node check-changed.mjs --base REF [--config FILE] [path ...]');process.exit(2);}

const git=(...a)=>execFileSync('git',a,{encoding:'utf8',maxBuffer:256*1024*1024,stdio:['ignore','pipe','pipe']});
const fail=message=>{console.error(message);process.exit(2);};
// Names with control characters (e.g. a newline) are shown quoted, as git does.
const show=f=>/[\x00-\x1f\x7f]/.test(f)?JSON.stringify(f):f;
const config=JSON.parse(await fs.readFile(configPath,'utf8'));
const tokens=new Set(tokenNames(JSON.parse(await fs.readFile(path.resolve(path.dirname(configPath),config.tokens||'../tokens/tokens.json'),'utf8'))));
const ignore=config.ignore||[];
const generatedTokens=await fs.readFile(path.join(here,'../tokens/tokens.css'),'utf8');
try{git('rev-parse','--verify','--quiet',`${base}^{commit}`);}catch{fail(`Base ref not found: ${base}. Fetch it first (in CI, check out with enough history, e.g. fetch-depth: 0).`);}
let mergeBase;
try{mergeBase=git('merge-base',base,'HEAD').trim();}catch{fail(`No merge base between ${base} and HEAD (unrelated or shallow history). Fetch more history and retry.`);}
// Plumbing diff-tree with -z: names arrive unquoted (Chinese, spaces, newlines) and
// user config such as core.quotePath, diff.renames or diff.relative cannot change them.
const tree=(...a)=>git('diff-tree','-r','-z','--no-commit-id','--diff-filter=ACMR',...a);
// Pathspecs resolve against the current directory, as before; output paths are repo-relative.
const inScope=new Set(tree('--name-only',mergeBase,'HEAD','--',...(scopes.length?scopes:['.'])).split('\0').filter(Boolean));
// Renames are detected on the whole tree, so a file moved into the scope keeps its baseline.
const fields=tree('--raw','--no-abbrev','-M',mergeBase,'HEAD').split('\0'),entries=[];
for(let i=0;i+1<fields.length&&fields[i];){
 const [,,before,headId,kind]=fields[i++].split(' ');
 const status=kind[0];
 if(status==='R'||status==='C')i++; // old pathname; the old ID is already in the header
 const file=fields[i++];
 entries.push({file,headId,oldId:status==='M'||status==='R'?before:null});
}
const changed=entries.filter(e=>inScope.has(e.file))
 .filter(({file:f})=>/\.(css|html?|m?js|jsx|tsx?)$/i.test(f))
 .filter(({file:f})=>!/\.(bundle|min)\.js$/i.test(f))
 .filter(({file:f})=>!f.split('/').some(part=>ignore.includes(part)))
 .filter(({file:f})=>!ignore.some(x=>f===x||f.startsWith(x.replace(/\/$/,'')+'/')))
 .filter(({file:f})=>!f.startsWith('design-system/'));

// Read immutable object IDs from diff-tree so no pathname ever enters the
// line-based batch protocol (even a filename containing a literal newline).
// --batch predates the newer -Z and --batch-command options.
function readBlobs(ids) {
 const blobs=new Map();
 if(!ids.length)return blobs;
 let data;
 try {
  data=execFileSync('git',['cat-file','--batch'],{
   input:ids.join('\n')+'\n',maxBuffer:256*1024*1024,stdio:['pipe','pipe','pipe']
  });
 } catch(error) {
  // A group of large objects may exceed the previous per-object buffer.
  if(error.code==='ENOBUFS'&&ids.length>1){
   const half=Math.floor(ids.length/2);
   return new Map([...readBlobs(ids.slice(0,half)),...readBlobs(ids.slice(half))]);
  }
  fail('Cannot read committed Git blobs: '+error.message);
 }
 let pos=0;
 for(const id of ids){
  const nl=data.indexOf(10,pos);
  const header=nl<0?'':data.toString('ascii',pos,nl);
  const fields=header.split(' ');
  if(fields.length!==3||fields[0]!==id||fields[1]!=='blob'||!/^\d+$/.test(fields[2]))
   fail('Expected a Git blob for '+id+', got '+header);
  const end=nl+1+Number(fields[2]);
  if(data[end]!==10)fail('Incomplete Git blob: '+id);
  blobs.set(id,data.toString('utf8',nl+1,end));
  pos=end+1;
 }
 if(pos!==data.length)fail('Unexpected trailing Git batch data');
 return blobs;
}

function* contents(entries){
 for(let offset=0;offset<entries.length;offset+=64){
  const group=entries.slice(offset,offset+64);
  const ids=new Set();
  for(const {headId,oldId} of group){
   ids.add(headId);
   if(oldId)ids.add(oldId);
  }
  const blobs=readBlobs([...ids]);
  for(const {file,headId,oldId} of group)
   yield {file,head:blobs.get(headId),old:oldId?blobs.get(oldId):''};
 }
}
// Keys take the source already split into lines, so each side is split once per file.
const text=(lines,line)=>(lines[line-1]||'').trim();
const key=(e,lines)=>`${e.rule}\u0000${e.message}\u0000${text(lines,e.line)}`;
const allowKey=(x,lines)=>`${x.reason}\u0000${text(lines,x.line)}`;
// Items whose key occurs more often at HEAD than at base, in HEAD order.
const extra=(now,head,before,old,k)=>{const budget=new Map();for(const e of before){const b=k(e,old);budget.set(b,(budget.get(b)||0)+1);}return now.filter(e=>{const h=k(e,head),left=budget.get(h)||0;if(left>0){budget.set(h,left-1);return false;}return true;});};
const added=[],exceptions=[];
for(const {file,head,old} of contents(changed)){
 // Token definitions are the source of the literals that consumer styles must avoid.
 if(path.basename(file)==='tokens.css'&&head===generatedTokens)continue;
 const now=inspect(head,file,tokens,config),before=inspect(old,file,tokens,config);
 const headLines=head.split('\n'),oldLines=old.split('\n');
 added.push(...extra(now.errors,headLines,before.errors,oldLines,key));
 exceptions.push(...extra(now.exceptions,headLines,before.exceptions,oldLines,allowKey));
}
for(const x of added)console.log(`${show(x.file)}:${x.line}:${x.column} ${x.rule} ${x.message}`);
for(const x of exceptions)console.log(`${show(x.file)}:${x.line}:1 ds-allow (new) ${x.reason}`);
console.log(`Checked ${changed.length} changed files against ${base}; ${added.length} new errors; ${exceptions.length} new ds-allow exceptions`);
if(process.env.GITHUB_STEP_SUMMARY){
 const rows=added.map(x=>`| \`${show(x.file)}:${x.line}\` | ${x.rule} | ${x.message} |`).join('\n');
 const allow=exceptions.map(x=>`- \`${show(x.file)}:${x.line}\` ${x.reason}`).join('\n');
 await fs.appendFile(process.env.GITHUB_STEP_SUMMARY,`### check-ui（仅本次改动）\n\n${changed.length} 个改动文件，${added.length} 处新增问题，${exceptions.length} 处新增 ds-allow。\n\n${rows?`| 位置 | 规则 | 说明 |\n| --- | --- | --- |\n${rows}\n\n`:''}${allow?`新增 ds-allow（请作者核对理由）：\n\n${allow}\n`:''}`);
}
process.exitCode=added.length?1:0;
