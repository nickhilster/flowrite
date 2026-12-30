import { build } from 'esbuild';
import { mkdir, copyFile, rm } from 'node:fs/promises';
await rm('dist', {recursive:true, force:true});
await mkdir('dist', {recursive:true});
await build({entryPoints:{background:'src/background/index.ts', content:'src/content/index.ts', panel:'src/panel/index.ts'}, outdir:'dist', bundle:true, format:'iife', target:'chrome116', sourcemap:false, minify:false});
for (const file of ['manifest.json','src/panel/panel.html','src/panel/panel.css']) {
  await copyFile(file, 'dist/'+file.split('/').at(-1));
}
