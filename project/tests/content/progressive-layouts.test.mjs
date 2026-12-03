import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeDocument} from '../../scripts/content/model.mjs';
import {planProgressiveSlide} from '../../scripts/content/visual-plan.mjs';
import {compileContent} from '../../scripts/content/compile.mjs';
import {reusableLayout,adjacentLayoutIssues} from '../../scripts/content/layout-policy.mjs';

const draft={
 title:'交付计划',
 slides:[{slideId:'methods',title:'区域节点形成协作网络',conclusion:'统一验收口径。',blocks:[
  {blockId:'a',label:'环境检查',text:'检查本地条件。'},
  {blockId:'b',label:'质量测试',text:'执行验收测试。'},
  {blockId:'c',label:'交付速度',text:'按时完成验收。'},
 ]}],
};
const canvas='theme17_canvas_composed',visual='theme17_visual_hero';
function normalized(designSpec){
 const document=normalizeDocument({...draft,slides:[{...draft.slides[0],designSpec}]});
 return [document.slides[0],document];
}
const intersect=(a,b)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;

test('all five archetypes plan non-overlapping and registered content geometry',()=>{
 const examples={
  '左大图+右三步+底通栏指标':'left-visual-right-steps-bottom-metrics',
  '中心概念图+四周发散气泡':'hub-spoke-radial',
  '深色沉浸式对比页':'dark-immersive-split',
  '超大数字卡+非对称分区':'hero-kpi-asymmetric',
  'declarative-grid':'declarative-grid',
 };
 for(const [composition,archetype]of Object.entries(examples)){
  const [slide,document]=normalized({composition});
  const result=compileContent(document);
  assert.equal(result.goal.slides[0].layout,canvas);
  const {props}=result.goal.slides[0],boxes=props.layout.nodes.filter(n=>!n.id.startsWith('meta:'));
  assert.equal(props.archetype,archetype);
  assert.equal(boxes.length,slide.blocks.length);
  assert.ok(boxes.every((a,i)=>boxes.slice(i+1).every(b=>!intersect(a,b))));
  if(archetype==='hub-spoke-radial')assert.equal(props.layout.radial.length,2);
  if(archetype==='declarative-grid')assert.equal(boxes.some(box=>box.focus),false);
  if(archetype==='dark-immersive-split'){
   assert.equal(props.palette,'dark');
   assert.equal(boxes.filter(box=>box.focus).length,1);
   assert.equal(Math.min(...boxes.map(box=>box.y)),160);
   assert.equal(Math.max(...boxes.map(box=>box.y+box.h)),620);
  }
 }
});

test('a two-column comparison fills the content band and shares the Theme17 header geometry',()=>{
 const [slide,document]=normalized({composition:'dark-immersive-split'});
 slide.blocks=slide.blocks.slice(0,2);
 const {props}=planProgressiveSlide(slide,document,'canvas');
 assert.deepEqual(props.layout.nodes.slice(0,2).map(({x,y,w,h})=>({x,y,w,h})),[
  {x:64,y:160,w:562,h:460},{x:654,y:160,w:562,h:460},
 ]);
 assert.deepEqual(props.layout.nodes.slice(2),[
  {id:'meta:title',x:64,y:40,w:1020,h:54},
  {id:'meta:conclusion',x:64,y:94,w:1060,h:66},
  {id:'meta:evidence',x:64,y:644,w:880,h:52},
 ]);
});

test('hero artwork and the executive overlay share the content band while the header and logo stay clear',()=>{
 for(const [composition,placement,visual] of [
  ['', 'half', {x:624,y:160,w:592,h:460}],
  ['全幅', 'full', {x:0,y:160,w:1280,h:460}],
 ]){
  const [slide,document]=normalized({preferredTrack:'visual',composition});
  slide.blocks=slide.blocks.slice(0,1);
  const {props}=planProgressiveSlide(slide,document,'visual');
  assert.equal(props.palette,'light');
  assert.equal(props.visualPlacement,placement);
  assert.deepEqual(props.layout.visual,visual);
  const [overlay]=props.layout.nodes;
  assert.equal(overlay.y-visual.y,visual.y+visual.h-(overlay.y+overlay.h));
  assert.ok(overlay.h>=330);
 }
});

test('custom zones retain their literal coordinates and reject geometry outside safe bounds',()=>{
 const zones=['a','b','c'].map((blockId,i)=>({blockId,x:64+i*400,y:190,w:350,h:150}));
 let [slide,document]=normalized({canvasZones:zones});
 const planned=planProgressiveSlide(slide,document,'canvas');
 assert.deepEqual(planned.props.layout.nodes.slice(0,3).map(({id,x,y,w,h})=>({blockId:id,x,y,w,h})),zones);
 zones[1].x=80;
 [slide,document]=normalized({canvasZones:zones});
 assert.throws(()=>planProgressiveSlide(slide,document,'canvas'),/交叠/);
});

test('track permissions, fallback and reuse keep the original rhythm rules',()=>{
 const [,document]=normalized({preferredTrack:'visual',visualElements:'两地之间的桥梁'});
 assert.equal(compileContent(document).goal.slides[0].layout,visual);
 const denied=compileContent({...document,designSpec:{allowTracks:['template']}});
 assert.notEqual(denied.goal.slides[0].layout,visual);
 assert.equal(denied.warnings[0].code,'DESIGN_TRACK_FALLBACK');
 for(const layout of [canvas,visual]){
  assert.ok(reusableLayout(layout));
  assert.equal(adjacentLayoutIssues([{layout},{layout}])[0].code,'ADJACENT_LAYOUT_REPEAT');
 }
});
