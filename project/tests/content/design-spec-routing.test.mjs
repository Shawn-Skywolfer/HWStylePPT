import test from 'node:test';
import assert from 'node:assert/strict';
import {diagnoseInputMode, requireEntryMode, requireWorkflowMode} from '../../scripts/content/workflow-mode.mjs';
import {normalizeDocument, reconcileDocument} from '../../scripts/content/model.mjs';
import {documentToTree, indexTree, treeToDocument, duplicateBranch, treeToMarkdown, markdownToTree} from '../../scripts/content/mindmap-model.mjs';

const draft = {title:'服务交付',slides:[{slideId:'p',title:'交付前明确责任',blocks:[{blockId:'a',label:'验收',text:'用清单核对交付范围。'}]}]};

test('diagnostics distinguish scattered notes, a structured outline and a storyboard', () => {
  assert.equal(diagnoseInputMode('库存、销售、客户回访，有几段访谈').mode,'fine');
  assert.equal(diagnoseInputMode('1. 市场规模\n2. 销售策略\n3. 后续行动').mode,'direct');
  assert.equal(diagnoseInputMode('第1页：封面\n第2页：左大图 + 右三步 + 底通栏指标，使用蓝色插画').mode,'storyboard');
});

test('legacy aliases and saved fine review guard survive three-mode routing', () => {
  assert.equal(requireWorkflowMode('yes'),'fine');
  assert.equal(requireWorkflowMode('fast'),'direct');
  assert.equal(requireWorkflowMode('分镜'),'storyboard');
  assert.throws(()=>requireWorkflowMode('constructor'),{code:'WORKFLOW_MODE_REQUIRED'});
  for (const mode of ['direct','fast','storyboard']) assert.throws(()=>requireEntryMode('direct',mode,'fine'),{code:'WORKFLOW_MODE_MISMATCH'});
  for (const entry of ['create','direct']) assert.equal(requireEntryMode(entry,'storyboard','storyboard'),'storyboard');
});

test('design-only edits version the slide; legacy drafts omit companion fields', () => {
  const original=normalizeDocument(draft);
  assert.equal(Object.hasOwn(original,'designSpec'),false);
  assert.equal(Object.hasOwn(original.slides[0],'designSpec'),false);
  const revised=structuredClone(original);
  revised.designSpec={paletteMode:'invalid',allowTracks:['visual','visual','invalid'],autoImageGeneration:'true'};
  revised.slides[0].designSpec={preferredTrack:'canvas',paletteOverride:'invalid',rawDirectives:' 精确保留\r\n '};
  const next=reconcileDocument(original,revised);
  assert.deepEqual(next.designSpec,{paletteMode:'strict-huawei',allowTracks:['visual'],autoImageGeneration:false});
  assert.deepEqual(next.slides[0].designSpec,{preferredTrack:'canvas',paletteOverride:'',rawDirectives:' 精确保留\r\n '});
  assert.equal(next.slides[0].version,2);
  assert.deepEqual(next.slides[0].blocks,original.slides[0].blocks);
});

test('design metadata stays off the mindmap and survives editing, duplication and annotated Markdown', () => {
  const doc=normalizeDocument({...draft,deckDesign:{rawDirectives:'全套指令 <保留>'},slides:[{...draft.slides[0],visualIntent:'历史视觉建议',slideDesign:{composition:'保持左右布局',visualElements:['桥梁'],emphasis:{blockId:'a'},rawDirectives:'原文\n  留白'}}]});
  const tree=documentToTree(doc),index=indexTree(tree);
  assert.deepEqual(index.order.map(n=>n.kind),['deck','slide','block','body']);
  index.nodes.get('b:a').text='新的标题';
  duplicateBranch(tree,'s:p');
  const restored=treeToDocument(markdownToTree(treeToMarkdown(tree)));
  assert.deepEqual(restored.designSpec,doc.designSpec);
  assert.deepEqual(restored.slides[0].designSpec,doc.slides[0].designSpec);
  assert.equal(restored.slides[0].visualIntent,'历史视觉建议');
  assert.equal(restored.slides[0].blocks[0].label,'新的标题');
  assert.deepEqual(restored.slides[1].designSpec,{...doc.slides[0].designSpec,emphasis:{blockId:restored.slides[1].blocks[0].blockId}});
});
