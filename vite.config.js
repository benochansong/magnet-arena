import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
const notices=readFileSync(new URL('./THIRD-PARTY-NOTICES.txt',import.meta.url),'utf8');
const legalNotice={
  name:'bundle-license-notices',
  apply:'build',
  enforce:'post',
  generateBundle:{order:'post',handler(_options,bundle){
    const html=bundle['index.html'];
    if(html?.type==='asset')html.source=String(html.source)+'\n<!--\n'+notices+'\n-->\n';
  }},
};
export default defineConfig({ base:'./', plugins:[viteSingleFile(),legalNotice] });
