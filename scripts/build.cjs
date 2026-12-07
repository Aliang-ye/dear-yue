const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');
const root = path.resolve(__dirname, '..');
esbuild.buildSync({entryPoints:[path.join(root,'src/main.js')],bundle:true,format:'iife',target:['es2020'],minify:true,legalComments:'eof',outfile:path.join(root,'assets/scene.js')});
fs.copyFileSync(path.join(root,'src/index.html'),path.join(root,'index.html'));
const license=fs.readFileSync(path.join(root,'node_modules/three/LICENSE'),'utf8');
fs.writeFileSync(path.join(root,'assets/THREE-LICENSE.txt'),license);
let portable=fs.readFileSync(path.join(root,'index.html'),'utf8');
for(const [file,type] of [['love.woff2','font/woff2'],['christmas.woff2','font/woff2'],['bgm.mp3','audio/mpeg']]) {
  portable=portable.replaceAll('./assets/'+file,'data:'+type+';base64,'+fs.readFileSync(path.join(root,'assets',file)).toString('base64'));
}
const script=fs.readFileSync(path.join(root,'assets/scene.js'),'utf8').replace(/<\/script/gi,'<\\/script');
portable=portable.replace('<script defer src="./assets/scene.js"></script>',()=>'<script>document.addEventListener("DOMContentLoaded",()=>{'+script+'});</script>');
const output=path.resolve(root,'../dear-yue/亲爱的玥-3D预览版.html');
fs.mkdirSync(path.dirname(output),{recursive:true});
fs.writeFileSync(output,portable);
console.log('Built local website and portable preview:',output);
