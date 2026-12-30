import { build } from 'esbuild';
import { readdir, mkdir, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
await rm('.test-build',{recursive:true,force:true});
await mkdir('.test-build',{recursive:true});
const files=(await readdir('tests/unit')).filter(f=>f.endsWith('.test.ts'));
await build({entryPoints:files.map(f=>'tests/unit/'+f),outdir:'.test-build',bundle:true,platform:'node',format:'esm',outExtension:{'.js':'.mjs'}});
const run=spawnSync(process.execPath,['--test',...files.map(f=>'.test-build/'+f.replace('.ts','.mjs'))],{stdio:'inherit'});
process.exitCode=run.status??1;
