import {copyFileSync,mkdirSync,mkdtempSync,renameSync,rmSync,existsSync} from 'node:fs';
import {basename,dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const output=resolve(process.argv[2]||join(root,'dist'));
if(basename(output)!=='dist'||existsSync(output))throw Error('Use a new, empty output path named dist; existing output is not overwritten.');
const runtime=[
 'index.html','app.js','daily-message.mjs','owner-public.mjs','nowruz.mjs','visit.js','style.css','core.mjs','events.mjs','notes.mjs','notes-store.mjs',
 'tasks.mjs','tasks-store.mjs','sw.js','manifest.webmanifest','assets/faravahar.svg',
 'icons/faravahar-192.png','icons/faravahar-512.png','icons/faravahar-maskable-512.png',
 'data/years/1405.json','data/years/1406.json','LICENSE'
];
mkdirSync(dirname(output),{recursive:true});
const stage=mkdtempSync(join(dirname(output),'.rooznama-dist-'));
try{
 for(const file of runtime){
  const target=join(stage,file);
  mkdirSync(dirname(target),{recursive:true});
  copyFileSync(join(root,file),target);
 }
 renameSync(stage,output);
}catch(error){rmSync(stage,{recursive:true,force:true});throw error;}
console.log('Rooznama public build: '+runtime.length+' allowlisted files in '+output);
