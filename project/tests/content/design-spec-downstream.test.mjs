import test from 'node:test';
import assert from 'node:assert/strict';
import {compileContent} from '../../scripts/content/compile.mjs';
import {scoreVisualCandidate,compareVisualCandidates} from '../../scripts/content/visual-strategy.mjs';
import {validateDesignChoices,designMessages} from '../../scripts/content/deck-design.mjs';
import {iconConfigForSlide} from '../../scripts/content/icon-plan.mjs';
import {iconAssignment,matchIcon} from '../../assets/huawei-icons.mjs';
import {applyAuthorizedDesignImages} from '../../scripts/content/design-media.mjs';

const draft={title:'服务交付',designSpec:{tone:'克制明亮'},slides:[{slideId:'p',title:'验收边界决定交付结果',designSpec:{composition:'按列表组织',visualElements:['桥梁','晨光']},blocks:[{blockId:'a',label:'验收口径',text:'用清单核对交付范围。'},{blockId:'b',label:'确认边界',text:'双方共同签字。'}]}]};
const op=layout=>({operations:[{op:'chooseLayout',slideId:'p',layout}]});

test('an explicit composition can change visual tier; the legacy guard still applies',()=>{
 const slide=draft.slides[0];
 const icon=scoreVisualCandidate(slide,{layout:'theme17_content_icon_pillars',plan:{icons:{count:3}}},draft);
 const editorial=scoreVisualCandidate(slide,{layout:'theme17_content_editorial'},draft);
 assert.equal(editorial.visual.honorsDesign,true);
 assert.ok(editorial.visual.reasons.some(reason=>reason.startsWith('遵循用户设计指令')));
 assert.equal(icon.visual.priorityTier,0);
 assert.equal([icon,editorial].sort(compareVisualCandidates)[0],editorial);
 const compiled={goal:{slides:[{id:'p',layout:icon.layout}]},design:[{slideId:'p',selected:icon.layout,candidates:[icon,editorial]}]};
 assert.equal(validateDesignChoices(op(editorial.layout),compiled).choices.p,editorial.layout);
 editorial.visual.honorsDesign=false;
 assert.throws(()=>validateDesignChoices(op(editorial.layout),compiled),{code:'VISUAL_PRIORITY_DOWNGRADE'});
 const request=JSON.parse(designMessages(draft,compiled)[1].content);
 assert.deepEqual(request.designSpec,draft.designSpec);
 assert.deepEqual(request.narrative[0].designSpec,slide.designSpec);
});

test('local icon hints steer automatic assignment and preserve a manual lock',()=>{
 const slide=structuredClone(draft.slides[0]);
 slide.designSpec.iconHints=['安全'];
 slide.blocks[1].iconHints=['成本'];
 slide.visuals={icons:{overrides:{b:{id:'stack'}}}};
 const config=iconConfigForSlide(slide);
 assert.equal(iconAssignment(slide.blocks[0],'a',config).id,matchIcon('安全').id);
 assert.ok(!matchIcon('安全').fallback);
 assert.equal(config.hints.b,'成本');
 assert.equal(iconAssignment(slide.blocks[1],'b',config).id,'stack');
});

test('prompt prefill is local and authorized generation preserves fallback without a provider',async()=>{
 const compiled=compileContent(draft);
 const prompt=compiled.mapping.slides[0].visualPlan.imagePrompt;
 assert.deepEqual(prompt,compiled.goal.preview.mediaPrompts.p);
 assert.match(prompt.prompt,/桥梁[\s\S]*克制明亮[\s\S]*按列表组织/);
 compiled.goal.slides[0].props.imageCount=1;
 const unexpected=()=>assert.fail('generation is not expected');
 await applyAuthorizedDesignImages('','',draft,compiled,{provider:unexpected,generate:unexpected});
 await applyAuthorizedDesignImages('','',{designSpec:{autoImageGeneration:true}},compiled,{provider:()=>({available:false}),generate:unexpected});
 assert.equal(compiled.warnings.at(-1).code,'DESIGN_IMAGE_PROVIDER_UNAVAILABLE');
 assert.deepEqual(compiled.goal.preview.mediaPrompts.p,prompt);
});
