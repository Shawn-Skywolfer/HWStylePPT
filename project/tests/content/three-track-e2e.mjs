import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright-core';
import {launchExportBrowser} from '../../scripts/preview/launch-export-browser.mjs';
import {ProjectStore} from '../../scripts/content/store.mjs';
import {prepareGeneration,executeGeneration} from '../../scripts/content/generation.mjs';
import {validateRenderedContent} from '../../scripts/content/rendered-validation.mjs';

const dir=path.resolve('.test-tmp/three-track-'+Date.now());
const slides=[
  {slideId:'cover',role:'cover',title:'供应链交付计划',conclusion:'把交付风险降到可控区间',blocks:[]},
  {slideId:'business',role:'body',title:'各节点执行统一验收标准',conclusion:'团队按同一套验收标准同步决策。',blocks:[
    {blockId:'inspection',label:'到货核验',text:'检查包装、序列号和交接记录。'},
    {blockId:'stock',label:'库存管理',text:'发现缺货后更新保供清单。'},
    {blockId:'delivery',label:'发运跟踪',text:'记录发运批次与预计到达时间。'},
  ]},
  {slideId:'composed',title:'双仓配置降低单点风险',conclusion:'用主备两条交付路径应对区域中断。',evidence:'来源：交付风险研讨纪要',designSpec:{preferredTrack:'canvas',composition:'深色沉浸式对比页',paletteOverride:'dark'},blocks:[
    {blockId:'primary',label:'主仓方案',text:'主仓覆盖常规发运，实时记录本地库存。',evidence:'主仓运营台账'},
    {blockId:'reserve',label:'备仓方案',text:'备仓接管异常订单，按缺货信号启动调拨。',evidence:'紧急调拨演练'},
  ]},
  {slideId:'hero',title:'交付网络连接供应与需求',conclusion:'跨区域协同把各节点连成一条可恢复的链。',evidence:'来源：网络规划访谈',designSpec:{preferredTrack:'visual',composition:'全出血视觉海报',visualElements:['红色悬索桥连接两个产业节点','暮色中的跨区域协作隐喻']},blocks:[
    {blockId:'network',label:'连接关键节点',text:'共享库存状态与交付承诺，统一异常响应。',evidence:'网络规划访谈记录'},
  ]},
];
const store=new ProjectStore(dir);
store.create({title:'供应链交付计划',goal:'介绍供应链交付韧性',brief:{workflowMode:'storyboard',audience:'交付主管',occasion:'运营研讨会',priority:'确保风险可追溯',confirmed:true},designSpec:{tone:'稳健、科技感',autoImageGeneration:false},slides});
store.action(store.read().revision,'confirm');
const {job}=prepareGeneration(store,store.read().revision);
const ready=await executeGeneration(store,job.id,{preview:false});
assert.equal(ready.generations.at(-1).status,'ready');
assert.equal(ready.generations.at(-1).warnings.length,0);
const work=path.join(dir,job.relativeDir);
const read=file=>JSON.parse(fs.readFileSync(path.join(work,file),'utf8'));
const goal=read('goal.json'),mapping=read('content-mapping.json');
const layouts=goal.slides.map(s=>s.layout);
assert.equal(layouts[0],'theme17_page004');
assert.match(layouts[1],/^theme17_(page|content_|chart_)/);
assert.deepEqual(layouts.slice(2),['theme17_canvas_composed','theme17_visual_hero']);
assert.match(mapping.slides[3].visualPlan.imagePrompt.prompt,/红色悬索桥[\s\S]*稳健、科技感[\s\S]*全出血视觉海报/);
const html=fs.readFileSync(path.join(work,'ppt/index.html'),'utf8');
assert.match(html,/data-conceptual-backdrop="bridge"/);
assert.match(html,/mediaPrompts/);

const screenshotDir=path.join(dir,'screenshots');
const validation=await validateRenderedContent(path.join(work,'ppt'),read('confirmed-content.json'),goal,{mapping,screenshotDir});
assert.deepEqual(validation.errors,[]);
assert.deepEqual(validation.bindingIssues,[]);
assert.equal(validation.checks.length,4);
const browser=await launchExportBrowser(chromium);
try{
  const page=await browser.newPage();
  let calls=0;
  await page.route('**/api/image-generate',route=>{calls++;return route.abort();});
  await page.goto(pathToFileURL(path.join(work,'ppt/index.html')).href);
  const controls=page.locator('#deck > [data-vm-slide-id="composed"] [data-prop-controls]');
  assert.deepEqual(JSON.parse(await controls.getAttribute('data-prop-controls')),[]);
  await page.evaluate(()=>window.go(3,{animate:false,force:true}));
  await page.locator('#image-source-panel [data-image-slot="0"]').click();
  assert.equal(await page.locator('[data-prompt]').inputValue(),mapping.slides[3].visualPlan.imagePrompt.prompt);
  assert.equal(await page.locator('[data-ai]').isChecked(),false);
  assert.equal(calls,0);
  await page.locator('#dashi-image-sources [data-close]').click();
  const slot=page.locator('#deck > [data-vm-slide-id="hero"] [data-progressive-slot]');
  await slot.evaluate(el=>el.dispatchEvent(new CustomEvent('dashi-picture-commit',{bubbles:true,detail:{src:'assets/huawei-logo.png',crop:{cx:.5,cy:.5,zoom:1}}})));
  await slot.locator('img').waitFor();
  assert.ok(await slot.evaluate(el=>el.parentElement.querySelector('[data-progressive-default]').hidden));
  await page.evaluate(()=>window.__dashiUndo.undo());
  await slot.locator('img').waitFor({state:'detached'});
  assert.equal(await slot.evaluate(el=>el.parentElement.querySelector('[data-progressive-default]').hidden),false);
}finally{await browser.close();}
const file=path.join(dir,'three-track.pptx');
const exportReport=path.join(dir,'editable-export-report.json');
const exportRun=spawnSync(process.execPath,['scripts/export-pptx.mjs',path.join(work,'ppt'),file,'--report',exportReport],{encoding:'utf8',timeout:120000,windowsHide:true});
assert.equal(exportRun.status,0,exportRun.stderr||exportRun.stdout||String(exportRun.error));
const exportSummary=JSON.parse(fs.readFileSync(exportReport,'utf8'));
assert.ok(exportSummary.slideSummaries[3].svgImages>=1,'conceptual art is exported with the editable overlay');
const require=createRequire(import.meta.url),JSZip=createRequire(require.resolve('pptxgenjs'))('jszip');
const deck=await JSZip.loadAsync(fs.readFileSync(file));
let editableFields=0;
for(const index of [2,3]){
  const xml=await deck.file(`ppt/slides/slide${index+1}.xml`).async('string');
  assert.match(xml,/<p:(pic|sp)>/);
  const shapeText=[...xml.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(shape=>[...shape[0].matchAll(/<a:t>(.*?)<\/a:t>/g)].map(run=>run[1]).join(''));
  const page=slides[index],expected=[page.title,page.conclusion,page.evidence,...page.blocks.flatMap(b=>[b.label,b.text,b.evidence])];
  for(const copy of expected){assert.ok(shapeText.some(text=>text.includes(copy)),`Missing editable copy on slide ${index+1}: ${copy}`);editableFields++;}
}
console.log(JSON.stringify({ok:true,layouts,renderedPages:validation.checks.length,errors:validation.errors.length,collisions:validation.bindingIssues.length,promptPrefill:true,editableFields,heroSvgImages:exportSummary.slideSummaries[3].svgImages,pptxBytes:fs.statSync(file).size,file,screenshotDir,exportReport,export:exportRun.stdout.trim()},null,2));
