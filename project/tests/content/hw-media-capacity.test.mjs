import test from 'node:test';import assert from 'node:assert/strict';
import {HW_DEFINITIONS} from '../../src/components/hw/contracts.mjs';import {validateHwPlanningCapacity} from '../../assets/hw-template-view.mjs';
const def=HW_DEFINITIONS.find(d=>d.layout==='theme17_content_hw_media_bento_matrix');
import {imageLayoutInfo} from '../../scripts/preview/layout-routes.mjs';
import {iconGeometry,iconCapacityProfiles} from '../../assets/huawei-icon-layout.mjs';
import {iconCandidates} from '../../scripts/content/icon-plan.mjs';
import {adaptationCapacity} from '../../scripts/content/layout-adaptation.mjs';
test('image labels use actual HW variant capacity, not the global template maximum',()=>{
 const layout='theme17_content_hw_media_stagger';
 assert.equal(imageLayoutInfo(layout).imageSlots,3);
 assert.equal(imageLayoutInfo(layout,{variant:'2'}).imageSlots,2);
 assert.equal(imageLayoutInfo(layout,{variant:'3'}).imageSlots,3);
});
test('initially hidden image is still included in direct-match and AI-adaptation capacity checks',()=>{
 const layout='theme17_content_icon_media',blocks=Array.from({length:4},(_,i)=>({blockId:'b'+i,label:'重点'+i,text:'说明'.repeat(18),evidence:''}));
 const slide={title:'业务要点',conclusion:'',evidence:'',blocks,board:{mode:'columns',nodes:[],edges:[]}};
 const doc={brief:{imagePolicy:'none'}};
 assert.ok(iconGeometry('media',blocks,{imageCount:0}));
 assert.equal(iconGeometry('media',blocks,{imageCount:1}),null);
 const rejections=[];
 assert.ok(!iconCandidates(slide,doc,{rejections}).some(c=>c.layout===layout));
 assert.ok(rejections.some(r=>r.layout===layout&&r.reason.includes('打开图片后')));
 slide.blocks=blocks.map(b=>({...b,text:'短正文'}));
 assert.equal(iconCandidates(slide,doc).find(c=>c.layout===layout).props.imageCount,0);
 assert.deepEqual(adaptationCapacity({id:layout,counts:[4],mediaCount:0}).geometryProfiles,iconCapacityProfiles('media',{counts:[4],imageCount:1}));
});
test('media Bento planning reserves the original title band, body padding and empty heading margin',()=>{
 const p={variant:'6',cards:[{blockId:'a',label:'专业问答',text:'独立OfficeAce Session按权限读取Wiki，回答一个跨资料问题，并打开引用核对。不能把每个新任务都变成重新建库。',evidence:''}]},geometry={nodes:[{w:180.328125,h:229}]};assert.throws(()=>validateHwPlanningCapacity(def,p,geometry),/HW_CONTENT_OVERFLOW/);p.cards[0].text='按权限回答问题，并核对引用。';assert.doesNotThrow(()=>validateHwPlanningCapacity(def,p,geometry));
});
