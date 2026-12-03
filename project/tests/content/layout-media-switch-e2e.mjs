import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright-core';
import {ProjectStore} from '../../scripts/content/store.mjs';
import {prepareGeneration,executeGeneration} from '../../scripts/content/generation.mjs';
import {compileContent} from '../../scripts/content/compile.mjs';
import {createLayoutRoutes} from '../../scripts/preview/layout-routes.mjs';
import {initExportRoutes,isAllowedExportRequest,handleSaveDeckState} from '../../scripts/preview/export-routes.mjs';
import {launchExportBrowser} from '../../scripts/preview/launch-export-browser.mjs';

const root=path.resolve(import.meta.dirname,'../..'),require=createRequire(import.meta.url),dir=fs.mkdtempSync(path.join(os.tmpdir(),'dashi-layout-media-switch-')),store=new ProjectStore(dir);
function slideSource(file){
 if(!file)return {title:'分类推进员工协作',conclusion:'按两类协作方式安排下一阶段试运行。',evidence:'回归测试材料',blocks:[{label:'应用组',text:'在日常任务中试用工具，持续记录使用问题。'},{label:'开发组',text:'筛选需求、协作开发并形成可复用的操作指南。'}]};
 const source=fs.readFileSync(file);
 assert.equal(createHash('sha256').update(source).digest('hex'),'cae667822e94d25ccf9d866b746380819afdc0f68f52e17861d95989c792c46e');
 const page=source.toString('utf8').split(/^### P24｜/m)[1].split(/^#{1,3} /m)[0];
 const blocks=[...page.matchAll(/^- \*\*(?:左侧|右侧)：(.+?)\*\*\r?\n((?:  - .+\r?\n)+)/gm)].map(([,label,lines])=>({label,text:[...lines.matchAll(/\x60([^\x60]+)\x60/g)].map(m=>m[1]).join('；')+'。'}));
 assert.equal(blocks.length,2);
 return {title:page.match(/上屏标题\*\*：\x60([^\x60]+)/)[1],conclusion:page.match(/唯一观点\*\*：([^\r\n]+)/)[1],blocks,evidence:'制作母稿 V4 · P24'};
}
const source=slideSource(process.env.DASHI_REGRESSION_SOURCE);
store.create({title:source.title,brief:{audience:'管理层',occasion:'内部复盘',priority:'说明协作路径',imagePolicy:'placeholders',workflowMode:'fine',confirmed:true},slides:[{...source,slideId:'p24',role:'body',board:{mode:'columns',nodes:[],edges:[]},blocks:source.blocks.map((block,i)=>({...block,blockId:'block'+i}))}]});
store.action(store.read().revision,'confirm');const job=prepareGeneration(store,store.read().revision);await executeGeneration(store,job.job.id,{preview:false});
const gen=path.join(dir,job.job.relativeDir),ppt=path.join(gen,'ppt'),doc=JSON.parse(fs.readFileSync(path.join(gen,'confirmed-content.json'))),initial='theme17_content_icon_pillars',target='theme17_content_hw_media_stagger',compiled=compileContent(doc,{choices:{p24:initial}});
for(const [name,data] of [['goal.json',compiled.goal],['content-mapping.json',compiled.mapping]])fs.writeFileSync(path.join(gen,name),JSON.stringify(data));
execFileSync(process.execPath,['--import',pathToFileURL(require.resolve('tsx/esm')).href,'scripts/render-goal-deck.jsx',path.join(gen,'goal.json'),path.join(ppt,'index.html')],{cwd:root,windowsHide:true});
const routes=createLayoutRoutes({root,serveRoot:ppt,allowed:isAllowedExportRequest,bridgeRunner:()=>{throw Error('No model calls expected');}}),errors=[];
let port;
const server=http.createServer(async(req,res)=>{try{const url=new URL(req.url,'http://127.0.0.1:'+port);
 if(await routes(req,res,url))return;
 if(url.pathname==='/api/save-deck-state')return handleSaveDeckState(req,res);
 if(url.pathname.startsWith('/api/image-')){res.setHeader('content-type','application/json');return res.end('{"jobs":[],"available":false}');}
 const file=path.resolve(ppt,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
 if(!file.startsWith(ppt+path.sep)||!fs.existsSync(file)){res.writeHead(404);return res.end();}
 res.setHeader('content-type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp'})[path.extname(file)]||'application/octet-stream');
 fs.createReadStream(file).pipe(res);
}catch(e){res.writeHead(500);res.end(e.message);}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));port=server.address().port;
initExportRoutes({root,serveRoot:ppt,exportDir:path.join(dir,'exports'),port,host:'127.0.0.1',localHostname:'localhost',lanIps:[]});
let browser;
try{
 browser=await launchExportBrowser(chromium);const page=await browser.newPage({viewport:{width:1700,height:1080}});page.setDefaultTimeout(20000);page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+port,{waitUntil:'networkidle'});await page.waitForFunction(()=>!document.querySelector('#page-layout-select')?.disabled);
 const select=page.locator('#page-layout-select'),candidate=select.locator('option[value="'+target+'"]');
 assert.equal(await candidate.count(),1,await select.innerText());assert.match(await candidate.textContent(),/最多 2 张|up to 2 images/);
 await select.selectOption(target);await page.waitForFunction(target=>window.__layoutTaskPanel?.data.jobs.some(j=>j.layout===target&&['applied','failed','conflict'].includes(j.status)),target,{timeout:60000});
 const result=routes.queue.list().at(-1);assert.equal(result.status,'applied',result.error);
 const slide=page.locator('#deck>.slide.active'),rows=page.locator('#preview-media-settings [data-media-slot-index]'),slot=i=>slide.locator('[data-hw-media="'+i+'"]'),toggle=(i,on)=>rows.nth(i).locator('[data-visible="'+on+'"]');
 assert.equal(await slide.getAttribute('data-vm-layout'),target);assert.equal(await rows.count(),2);
 await toggle(0,false).click();await toggle(1,false).click();assert.equal(await slide.locator('[data-hw-media]').count(),0);
 await toggle(1,true).click();await slot(1).waitFor();assert.equal(await slot(0).count(),0);assert.equal(await toggle(1,true).getAttribute('aria-pressed'),'true');
 await slot(1).click();await page.locator('#dashi-image-sources[open]').waitFor();const chooser=page.waitForEvent('filechooser');await page.locator('#dashi-image-sources [data-local]').click();await(await chooser).setFiles(path.join(root,'assets/huawei-logo.png'));await page.locator('.dashi-image-cropper [data-confirm]').click();await slot(1).locator('img').waitFor();
 await toggle(1,false).click();assert.equal(await slot(1).count(),0);await page.locator('#preview-undo').click();await slot(1).locator('img').waitFor();
 await page.evaluate(()=>window.__deckViewModel.saveToServer());await page.reload({waitUntil:'networkidle'});await slot(1).locator('img').waitFor();assert.equal(await slot(0).count(),0);assert.equal(await rows.count(),2);assert.deepEqual(errors,[]);
 console.log(JSON.stringify({ok:true,from:initial,to:target,actualImageSlots:2,independentToggle:true,upload:true,undo:true,reload:true,dir}));
}finally{routes.close();await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
