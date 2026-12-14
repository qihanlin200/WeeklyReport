import {readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {zipSync} from 'fflate';

// DSH reads package.json directly in the selected directory. No wrapper folder.
const root = new URL('./bundle/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
const files = {};
function collect(path) {
  for (const entry of readdirSync(new URL(path, root), {withFileTypes:true})) {
    if (entry.name.startsWith('.')) continue;
    const name = path + entry.name;
    if (entry.isDirectory()) collect(name + '/');
    else if (entry.isFile()) files[name] = readFileSync(new URL(name, root));
    else throw Error('Unexpected bundle entry: ' + name);
  }
}
collect('');
if (!manifest.name || !manifest.dsh?.bundle?.patch) throw Error('Missing DSH manifest');
for (const path of [manifest.dsh.bundle.patch, manifest.exports['.'], manifest.exports['./client'],
  'skills/weekly-report-polish/SKILL.md', 'locale/zh.json', 'icon.png']) {
  if (!files[path.replace(/^\.\//,'')]?.length) throw Error('Missing bundle file: ' + path);
}
const archive = 'WeeklyReport-DSH-' + manifest.version + '.zip';
writeFileSync(new URL('../' + archive, import.meta.url), zipSync(files));
console.log(archive);
