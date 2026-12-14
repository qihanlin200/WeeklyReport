import {build} from 'esbuild';
import fs from 'node:fs';
const name='@local/poster-studio';
await build({entryPoints:['src/entry.jsx'],outfile:'client.js',format:'cjs',bundle:true,external:['react'],loader:{'.css':'text','.ttf':'dataurl','.png':'dataurl'},target:'es2020',minify:true,legalComments:'eof',banner:{js:'window.__ModuleLoader__.load({id:'+JSON.stringify(name)+',factory(require){const module={exports:{}};'},footer:{js:'return module.exports.default;}});'}});
const root=JSON.parse(fs.readFileSync('package.json'));
fs.mkdirSync('bundle/locale',{recursive:true});
fs.cpSync('../skills/weekly-report-polish','bundle/skills/weekly-report-polish',{recursive:true});
fs.writeFileSync('bundle/package.json',JSON.stringify({name,version:root.version,private:true,type:'module',exports:{'.':'./index.js','./client':'./client.js','./locale/*.json':'./locale/*.json','./icon':'./icon.png'},files:['client.js','index.js','polish.js','polish-settings.js','heading.js','hotspots.js','save-dialog.js','skills','docs','locale','icon.png','licenses','cordis.patch.yml'],dsh:{bundle:{patch:'./cordis.patch.yml'},client:{platform:'web',immediately:true,inject:['@deepseek-ai/dsh-client-ui-sidebar']}}},null,2));
for(const f of ['client.js','index.js','polish.js','polish-settings.js','heading.js','hotspots.js','save-dialog.js','docs','cordis.patch.yml','locale','icon.png','licenses'])fs.cpSync(f,'bundle/'+f,{recursive:true});
