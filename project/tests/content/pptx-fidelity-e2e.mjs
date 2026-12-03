import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {chromium} from 'playwright-core';
import {PNG} from 'pngjs';
import {exportEditablePptxFromUrl} from '../../packages/html-deck-to-pptx/src/editable.mjs';
import {launchExportBrowser} from '../../scripts/preview/launch-export-browser.mjs';

const dir=path.resolve('.test-tmp/pptx-fidelity-'+Date.now());
const require=createRequire(import.meta.url),JSZip=createRequire(require.resolve('pptxgenjs'))('jszip');
const png=new PNG({width:2900,height:1740});
for(let y=0;y<png.height;y++)for(let x=0;x<png.width;x++){
 const at=(y*png.width+x)*4;
 png.data[at]=x%251;png.data[at+1]=y%239;png.data[at+2]=(x+y)%199;png.data[at+3]=255;
}
const original=PNG.sync.write(png);
const html=`<!doctype html><meta charset="utf-8"><style>
html,body{margin:0;background:white}#deck,.slide{position:relative;width:1920px;height:1080px;background:#fff}
.slot{position:absolute;overflow:hidden}.pic{position:absolute;display:block;left:-200px;top:-150px;width:1000px;height:600px}
.copy{position:absolute;font:32px/48px Arial;margin:0;padding:0}
</style><div id="deck"><section class="slide active" data-vm-slide-id="fidelity">
<div class="slot" data-dashi-host-image-slot="true" style="left:100px;top:120px;width:570px;height:310px"><img class="pic" src="/original.png" alt=""></div>
<div class="slot" data-dashi-host-image-slot="true" style="left:710px;top:130px;width:350px;height:260px;background:repeating-linear-gradient(130deg,#ddd 0 12px,#eee 12px 24px)">点击上传图片</div>
<div class="bt-unicorn-frame" style="position:absolute;left:1330px;top:110px;width:200px;height:120px;background:#fff"></div>
<div class="bt-unicorn-frame" style="position:absolute;left:1330px;top:260px;width:180px;height:110px;background:#fff"></div>
<div class="copy" style="left:100px;top:550px;width:300px">First explicit line<br>Second explicit line</div>
<p class="copy" style="left:500px;top:550px;width:172px">Automatic wrapping keeps words in one editable text box.</p>
<div data-editable-id="manual" class="copy" style="left:850px;top:550px;width:290px">Editable first line<div>Editable second line</div></div>
</section></div><script>window.__getVisibleSlides=()=>[document.querySelector('.slide')];window.go=()=>{};</script>`;
const server=http.createServer((req,res)=>{
 if(req.url==='/original.png'){res.setHeader('content-type','image/png');return res.end(original);}
 const asset=/^\/(pptxgen\.bundle\.js|html-to-image\.js|editable-pptx-browser\.js)$/.exec(req.url);
 if(asset){
  const files={'pptxgen.bundle.js':'node_modules/pptxgenjs/dist/pptxgen.bundle.js','html-to-image.js':'node_modules/html-to-image/dist/html-to-image.js','editable-pptx-browser.js':'assets/vendor/editable-pptx-browser.js'};
  res.setHeader('content-type','text/javascript');return res.end(fs.readFileSync(files[asset[1]]));
 }
 res.setHeader('content-type','text/html;charset=utf-8');res.end(html);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
async function check(bytes){
 const zip=await JSZip.loadAsync(bytes),xml=await zip.file('ppt/slides/slide1.xml').async('string');
 const photos=[...xml.matchAll(/<p:pic>[\s\S]*?<\/p:pic>/g)];
 assert.equal(photos.length,1,'only the non-empty original photo should become a picture');
 assert.match(photos[0][0],/<a:srcRect l="20000" r="23000" t="25000" b="23333"\/>/);
 assert.doesNotMatch(xml,/点击上传图片/);
 const assets=Object.entries(zip.files).filter(([name,v])=>!v.dir&&name.startsWith('ppt/media/'));
 assert.equal(assets.length,1);assert.deepEqual(await assets[0][1].async('nodebuffer'),original,'original PNG bytes and resolution survive export');
 const textBoxes=[...xml.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(m=>m[0]);
 for(const [first,last] of [['First explicit line','Second explicit line'],['Automatic','text box.'],['Editable first line','Editable second line']]){
  const box=textBoxes.find(b=>b.includes(first));
  assert.ok(box?.includes(last),first+' and '+last+' must be in one editable textbox');
  assert.ok((box.match(/<a:p>/g)||[]).length>=2,'line breaks remain inside that textbox');
 }
}
try{
 fs.mkdirSync(dir,{recursive:true});browser=await launchExportBrowser(chromium);
 const url='http://127.0.0.1:'+server.address().port,outFile=path.join(dir,'pptx-fidelity.pptx');
 await exportEditablePptxFromUrl(browser,url,{outFile});await check(fs.readFileSync(outFile));
 const page=await browser.newPage({viewport:{width:1920,height:1080}});await page.goto(url);
 for(const name of ['pptxgen.bundle.js','html-to-image.js','editable-pptx-browser.js'])await page.addScriptTag({url:url+'/'+name});
 const data=await page.evaluate(async()=>{
  const {blob}=await window.__editablePptxBrowser.exportEditablePptxInBrowser();
  return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=reject;reader.readAsDataURL(blob);});
 });
 await check(Buffer.from(data,'base64'));
 console.log(JSON.stringify({ok:true,outFile,originalSize:[png.width,png.height],pictureCount:1,multilineTextBoxes:3,paths:['service','browser']}));
}finally{await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
