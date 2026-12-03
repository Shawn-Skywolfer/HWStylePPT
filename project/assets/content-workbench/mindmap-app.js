import {NODE_NAMES,defaultCollapsed,documentToTree,treeToDocument,indexTree,createChild,createSibling,addField,removeNode,moveNode,shiftNode,indentNode,duplicateBranch,treeToMarkdown,markdownToTree,layoutMindmap,mindmapSvg} from '/mindmap-model.mjs';
import {createDiagnostics} from '/diagnostics-ui.js';
import {installBridgeUi} from '/bridge-ui.js';
import {installCapacityUi} from '/capacity-ui.js';
import {createWorkbenchSession} from '/workbench-session.js';
import {contentIssues,assertContentReady} from '/content-requirements.mjs';
import {DESIGN_TRACKS} from '/design-spec.mjs';
const diagnosticsStyle=document.createElement('link');diagnosticsStyle.rel='stylesheet';diagnosticsStyle.href='/diagnostics.css';document.head.append(diagnosticsStyle);
const generationStyle=document.createElement('link');generationStyle.rel='stylesheet';generationStyle.href='/generation-progress.css';document.head.append(generationStyle);
const $=s=>document.querySelector(s),clone=x=>structuredClone(x),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),uid=p=>p+'-'+crypto.randomUUID();
const types={fact:'事实',insight:'观点',paragraph:'正文',bullet:'要点',action:'行动',risk:'风险',metric:'指标',chart:'图表',data:'数据',table:'表格',quote:'引用','legacy-field':'旧稿字段'};
const labels={draft:'草稿',editing:'待确认',confirmed:'已确认',queued:'排队中',pending:'等待 Agent',running:'执行中',paused:'已暂停',cancelled:'已取消',failed:'失败',accepted:'已应用',proposed:'待接受',ready:'已生成'};
const session=createWorkbenchSession();
let project,status,tree,index,layout,selectedId=new URLSearchParams(location.search).get('node')||(new URLSearchParams(location.search).get('slide')?'s:'+new URLSearchParams(location.search).get('slide'):'deck'),editor=null,collapsed=new Set(),focusId='deck',view={x:30,y:20,k:.75},busy=false,fetching=false,dragging=false,pan=null,taskId=null,proposalId=null,initial=true,timer,searchTimer;
let mutationQueue=Promise.resolve(),editorSavePromise=null;function serial(fn){const result=mutationQueue.then(fn,fn);mutationQueue=result.catch(()=>{});return result;}
$('#settings').insertAdjacentHTML('beforebegin','<button id="diagnostics">诊断控制台 <span id="diagnostics-count">0</span></button>');
$('#compile-check').insertAdjacentHTML('afterend','<div class="repair-entry"><button id="refine-page">AI 精炼候选</button><button id="split-page">AI 拆页候选</button><small>先预览确认，不覆盖正式稿</small></div>');
const diagnostics=createDiagnostics({getProject:()=>project,getSlideId:()=>currentSlide()?.slideId,getMode:()=>$('#ai-mode').value,saveEditor,operation,locate,api,settings:()=>$('#settings').click(),check:()=>$('#compile-check').click(),viewTask:id=>{taskId=id;renderAi();$('#view-proposal').click();}});
document.addEventListener('diagnostics-disposition-change',()=>{if(project){renderActivity();renderAi();renderState();}});
$('#generate').insertAdjacentHTML('afterend','<section id="generation-progress" aria-live="polite" hidden></section>');
$('#refine-page').onclick=()=>diagnostics.startRepair('refine');$('#split-page').onclick=()=>diagnostics.startRepair('split');
installBridgeUi(api);
const capacity=installCapacityUi({api,getProject:()=>project,saveEditor,operation,locate,setPolicy:(slideId,value)=>transaction(root=>{const n=indexTree(root).nodes.get('s:'+slideId);if(!n)throw new Error('页面已移除');if(value==='single')n.meta.pagination='single';else delete n.meta.pagination;return n.id;},'修改分页要求')});
async function api(route,data){try{return await session.request(route,data);}catch(e){e.source=route==='compile-check'?'全篇版式预检':route==='generate'?'PPT 生成':route.startsWith('ai/')?'AI 内容修改':'操作 · '+route;throw e;}}
function notify(message,keep=false){diagnostics.notify(message,keep);}
function fail(e){diagnostics.fail(e);}
$('#export').addEventListener('click',e=>{if(editor?.dirty){e.stopImmediatePropagation();notify('请先保存当前节点草稿，再导出完整内容。');}},true);
function key(suffix){return 'dashi-mindmap:'+project.projectId+':'+suffix;}
function stash(){if(editor?.dirty)localStorage.setItem(key('edit:'+editor.id),JSON.stringify(editor));}
function readDraft(id){try{return JSON.parse(localStorage.getItem(key('edit:'+id))||'null');}catch{return null;}}
function saveView(){localStorage.setItem(key('view'),JSON.stringify({collapsed:[...collapsed],focusId,view}));}
function currentNode(){return index?.nodes.get(selectedId);}
function currentSlide(){const id=currentNode()?.slideId;return project.current.slides.find(s=>s.slideId===id);}
function absorb(result,{edit=false}={}){
 project=result.project;status=result.status;tree=documentToTree(project.current);index=indexTree(tree);
 if(!index.nodes.has(selectedId)){stash();selectedId='deck';editor=null;}
 if(initial){let saved;try{saved=JSON.parse(localStorage.getItem(key('view'))||'null');}catch{}if(saved&&Array.isArray(saved.collapsed)&&saved.view){collapsed=new Set(saved.collapsed);focusId=saved.focusId;view=saved.view;}else{collapsed=defaultCollapsed(tree);for(let n=index.parents.get(selectedId);n;n=index.parents.get(n.id))collapsed.delete(n.id);}}
 if(!index.nodes.has(focusId))focusId='deck';
 renderOutline();renderMap();renderState();renderAi();renderActivity();diagnostics.sync();capacity.sync();
 const n=currentNode();if(edit||!editor||editor.id!==selectedId||(!editor.dirty&&editor.base.text!==n.text))renderEditor();
 renderDesignCard();
 if(initial){initial=false;requestAnimationFrame(()=>fit());}
}
function transaction(change,label='修改脑图'){return serial(async()=>{
 if(project.workspacePaused)throw new Error('工作台任务已暂停，请先继续。');busy=true;renderState();
 try{for(let attempt=0;attempt<3;attempt++){const latest=await api('project'),draft=documentToTree(latest.project.current),next=await change(draft,latest.project.current);try{const result=await api('document',{revision:latest.project.revision,contentRevision:latest.project.contentRevision,document:treeToDocument(draft),label});if(next)selectedId=next;absorb(result);return result;}catch(e){if(e.code!=='VERSION_CONFLICT'||attempt===2)throw e;}}}finally{busy=false;renderState();}
});}
function operation(route,payload){if(route.endsWith('/control')&&['pause','cancel'].includes(payload?.action))return controlOperation(route,payload);return serial(async()=>{busy=true;renderState();try{const latest=await api('project'),result=await api(route,{revision:latest.project.revision,contentRevision:latest.project.contentRevision,...payload});absorb(result);return result;}finally{busy=false;renderState();}});}
async function controlOperation(route,payload){if(!['pause','cancel'].includes(payload.action))return operation(route,payload);const result=await api(route,{revision:project.revision,...payload});absorb(result);if(result.warning)notify(result.warning,true);return result;}
function renderOutline(){
 $('#project-title').textContent=project.current.title;$('#progress').textContent=project.current.slides.length+' 页 · '+status.confirmed+' 页已确认 · '+index.order.length+' 个节点';
 $('#slides').innerHTML=project.current.slides.map((s,i)=>`<button class="slide-nav ${currentNode()?.slideId===s.slideId?'active':''} ${s.status}" data-slide="${esc(s.slideId)}"><span class="num">${String(i+1).padStart(2,'0')}</span><span class="label">${esc(s.title||'未填写页面论点')}</span><i class="status-dot" title="${labels[s.status]}"></i></button>`).join('');renderSearch();
}
function renderSearch(){
 const q=$('#search').value.trim().toLowerCase();$('#search-results').hidden=!q;$('#slides').hidden=!!q;if(!q)return;
 const matches=index.order.filter(n=>n.text.toLowerCase().includes(q));$('#search-results').innerHTML=matches.length?matches.slice(0,100).map(n=>`<button class="search-result" data-locate="${esc(n.id)}">${esc(n.text.slice(0,100)||NODE_NAMES[n.kind])}<small>${NODE_NAMES[n.kind]}${n.slideId?' · 第 '+(project.current.slides.findIndex(s=>s.slideId===n.slideId)+1)+' 页':''}</small></button>`).join(''):'<p class="muted">没有找到节点</p>';
}
function renderMap(){
 const root=index.nodes.get(focusId)||tree;layout=layoutMindmap(root,collapsed);const svg=$('#map-lines');svg.setAttribute('width',layout.width);svg.setAttribute('height',layout.height);svg.innerHTML=layout.links.map(l=>`<path class="map-link ${l.from===root.id?'primary-link':''}" d="M${l.x1} ${l.y1} C${(l.x1+l.x2)/2} ${l.y1},${(l.x1+l.x2)/2} ${l.y2},${l.x2} ${l.y2}"/>`).join('');
 const query=$('#search').value.trim().toLowerCase();$('#map-nodes').innerHTML=layout.nodes.map(n=>`<div class="map-node ${n.id===selectedId?'selected':''} ${query&&n.text.toLowerCase().includes(query)?'search-match':''}" role="treeitem" tabindex="-1" aria-level="${n.depth+1}" aria-selected="${n.id===selectedId}" ${n.childCount?`aria-expanded="${!collapsed.has(n.id)}"`:''} data-node="${esc(n.id)}" data-kind="${n.kind}" draggable="${['slide','block','detail'].includes(n.kind)}" title="${esc(n.text||NODE_NAMES[n.kind])}"><span class="node-tag">${NODE_NAMES[n.kind]}${n.kind==='slide'?' · '+labels[project.current.slides.find(s=>s.slideId===index.nodes.get(n.id).slideId)?.status||'draft']:''}</span><span class="node-copy">${esc(n.text||(n.kind==='body'?'正文（双击填写）':NODE_NAMES[n.kind]+'（待填写）'))}</span>${n.childCount?`<span class="fold" role="button" aria-label="${collapsed.has(n.id)?'展开':'折叠'}分支" data-fold="${esc(n.id)}">${collapsed.has(n.id)?'+'+n.childCount:'−'}</span>`:''}</div>`).join('');
 const invalid=new Map(contentIssues(project.current).map(issue=>[issue.nodeId,issue]));
 for(const n of layout.nodes){const el=[...$('#map-nodes').children].find(e=>e.dataset.node===n.id);Object.assign(el.style,{left:n.x+'px',top:n.y+'px',width:n.w+'px',height:n.h+'px'});if(invalid.has(n.id)){el.classList.add('node-invalid');el.setAttribute('aria-invalid','true');el.title=invalid.get(n.id).message;}}
 $('#map-world').style.width=layout.width+'px';$('#map-world').style.height=layout.height+'px';applyView();const ancestors=[];for(let n=currentNode();n;n=index.parents.get(n.id))ancestors.unshift(n.text.slice(0,20)||NODE_NAMES[n.kind]);$('#breadcrumb').textContent=ancestors.join(' › ');$('#selection-status').textContent=NODE_NAMES[currentNode().kind]+' · '+(currentNode().text.length)+' 字 · '+(currentNode().children.length)+' 个子节点';
}
function applyView(){$('#map-world').style.transform=`translate(${view.x}px,${view.y}px) scale(${view.k})`;$('#zoom-reset').textContent=Math.round(view.k*100)+'%';}
function fit(){const r=$('#map-viewport').getBoundingClientRect();view.k=Math.min(1,Math.max(.12,Math.min((r.width-70)/layout.width,(r.height-60)/layout.height)));view.x=(r.width-layout.width*view.k)/2;view.y=(r.height-layout.height*view.k)/2;applyView();saveView();}
function zoom(factor,point){const r=$('#map-viewport').getBoundingClientRect(),x=point?.x??r.width/2,y=point?.y??r.height/2,old=view.k;view.k=Math.max(.12,Math.min(2.5,old*factor));view.x=x-(x-view.x)*view.k/old;view.y=y-(y-view.y)*view.k/old;applyView();saveView();}
function locate(id,{center=true}={}){
 if(!index.nodes.has(id))return;if(focusId!=='deck'&&!layout.index.nodes.has(id))focusId='deck';
 for(let n=index.parents.get(id);n;n=index.parents.get(n.id))collapsed.delete(n.id);select(id);if(center){const n=layout.nodes.find(p=>p.id===id),r=$('#map-viewport').getBoundingClientRect();if(n){view.k=Math.max(.55,view.k);view.x=r.width/2-(n.x+n.w/2)*view.k;view.y=r.height/2-(n.y+n.h/2)*view.k;applyView();}}saveView();
}
function select(id){if(!index.nodes.has(id))return;if(editor?.id!==id){stash();editor=null;}selectedId=id;taskId=null;renderMap();renderOutline();renderEditor();renderDesignCard();renderAi();renderState();}
let designCardKey;
function renderDesignCard(){
 const card=$('#design-directives'),form=$('#design-fields'),node=currentNode();
 const deck=node.kind==='deck',owner=deck?node:index.nodes.get('s:'+node.slideId);
 const base=owner.meta.designSpec,legacy=owner.meta.visualIntent||'';
 const cardKey=JSON.stringify([owner.id,base,legacy]);
 if(designCardKey===cardKey)return;
 if(designCardKey && JSON.parse(designCardKey)[0]!==owner.id)card.open=false;
 designCardKey=cardKey;
 const design=base||{},trackLabels={template:'标准模板',canvas:'自由画布',visual:'视觉主导'};
 const selectField=(key,label,options,fallback='')=>`<label>${label}<select name="${key}">${Object.entries(options).map(([id,name])=>`<option value="${id}" ${id===(design[key]??fallback)?'selected':''}>${name}</option>`).join('')}</select></label>`;
 const area=(key,label,value=design[key])=>`<label>${label}<textarea name="${key}" rows="2">${esc(value)}</textarea></label>`;
 const emphasis=design.emphasis==null?'':typeof design.emphasis==='string'?design.emphasis:JSON.stringify(design.emphasis);
 form.innerHTML=(deck
  ? area('tone','整体调性')+selectField('density','信息密度',{'':'默认',minimal:'简洁',balanced:'均衡',detailed:'详尽'})
   + selectField('paletteMode','配色模式',{'strict-huawei':'标准华为','accent-allowed':'华为红强调','dark-impact':'局部炭黑重点'},'strict-huawei')
   + `<fieldset><legend>允许轨道</legend>${DESIGN_TRACKS.map(track=>`<label class="check"><input name="allowTracks" type="checkbox" value="${track}" ${(design.allowTracks??DESIGN_TRACKS).includes(track)?'checked':''}>${trackLabels[track]}</label>`).join('')}</fieldset><label class="check"><input name="autoImageGeneration" type="checkbox" ${design.autoImageGeneration===true?'checked':''}>授权自动生图（可能产生费用）</label>`
  : selectField('preferredTrack','首选轨道',{'':'自动',...trackLabels})+area('composition','构图')
   + area('visualElements','视觉元素',Array.isArray(design.visualElements)?design.visualElements.join('\n'):design.visualElements)
   + area('iconHints','图标关键词（每行一个）',design.iconHints?.join('\n'))+area('emphasis','强调内容',emphasis)
   + selectField('paletteOverride','本页配色',{'':'随全套',light:'标准华为',dark:'局部炭黑重点',accent:'华为红强调'})
   + (legacy?area('visualIntent','视觉建议',legacy):''))
  +area('rawDirectives','原始设计指令')+'<button type="submit">保存设计指令</button>';
 const initial=new FormData(form);
 form.onsubmit=async event=>{
  event.preventDefault();
  const changes=new FormData(form),updated=clone(design),button=form.querySelector('button');
  for(const key of new Set([...initial.keys(),...changes.keys()])){
   if(JSON.stringify(initial.getAll(key))===JSON.stringify(changes.getAll(key)))continue;
   const value=changes.get(key)||'';
   if(key==='allowTracks')updated[key]=changes.getAll(key);
   else if(key==='autoImageGeneration')updated[key]=changes.has(key);
   else if(key==='iconHints'||(key==='visualElements'&&Array.isArray(design[key])))updated[key]=value.split(/\r?\n/).filter(Boolean);
   else if(key==='emphasis'&&/^\s*[\[{]/.test(value)){try{updated[key]=JSON.parse(value);}catch{updated[key]=value;}}
   else if(key!=='visualIntent')updated[key]=value;
  }
  button.disabled=true;
  try{
   await transaction(root=>{
    const target=indexTree(root).nodes.get(owner.id);
    if(!target||JSON.stringify(target.meta.designSpec)!==JSON.stringify(base)||(target.meta.visualIntent||'')!==legacy)throw new Error('设计指令已被其他操作更新，请重新打开后再保存。');
    if(JSON.stringify(updated)!==JSON.stringify(design))target.meta.designSpec=updated;
    if(changes.has('visualIntent'))target.meta.visualIntent=changes.get('visualIntent');
   },'编辑设计指令');
  }catch(error){fail(error);}finally{button.disabled=false;}
 };
}
function renderEditor(){
 const n=currentNode(),saved=readDraft(n.id);editor=saved||{id:n.id,base:{text:n.text,type:n.meta?.type,role:n.meta?.role},values:{text:n.text,type:n.meta?.type,role:n.meta?.role},dirty:false,paused:false,undo:[],redo:[]};
 $('#inspector-title').textContent=n.kind==='slide'?'页面观点':n.kind==='block'?'内容块标题':NODE_NAMES[n.kind];$('#node-kind').textContent=NODE_NAMES[n.kind];
 $('#editor').innerHTML=`${n.kind==='slide'?`<label>页面角色<select id="edit-role">${['cover','section','body','process','actions','risks','comparison','metrics','table'].map(v=>`<option value="${v}" ${v===editor.values.role?'selected':''}>${({cover:'封面',section:'章节',body:'正文',process:'流程',actions:'行动',risks:'风险',comparison:'对比',metrics:'图表 / 指标',table:'表格'})[v]}</option>`).join('')}</select></label>`:''}${n.kind==='block'?`<label>内容类型<select id="edit-type">${Object.entries(types).map(([k,v])=>`<option value="${k}" ${k===editor.values.type?'selected':''}>${v}</option>`).join('')}</select></label>`:''}<label>${n.kind==='data'?'JSON 数据（保留真实数值）':'完整内容'}<textarea id="edit-text" rows="${n.kind==='data'?9:5}" ${editor.paused?'disabled':''}>${esc(editor.values.text)}</textarea></label><div class="edit-actions"><button id="apply-edit" class="primary" ${editor.paused?'disabled':''}>保存节点</button><button id="pause-edit">${editor.paused?'继续':'暂存编辑'}</button><button id="cancel-edit">取消</button></div><p class="hint">${editor.dirty?'草稿尚未提交；Ctrl+Enter 保存，Esc 取消。':'双击 / F2 编辑；长文字在这里完整显示。'}${saved?'本地未提交草稿已恢复。':''}</p>${n.kind==='block'?'<p class="hint">正文、来源、数据是此块的独立子节点；子要点可继续向右分支。</p>':''}`;
 for(const field of ['text','type','role']){const el=$('#edit-'+field);if(!el)continue;if(editor.paused)el.disabled=true;el.addEventListener('input',()=>{editor.undo.push(clone(editor.values));editor.redo=[];editor.values[field]=el.value;editor.dirty=JSON.stringify(editor.values)!==JSON.stringify(editor.base);stash();$('#save-state').textContent='节点草稿未提交';renderState();});}
 $('#apply-edit').onclick=()=>saveEditor().catch(fail);$('#pause-edit').onclick=()=>{editor.paused=!editor.paused;stash();renderEditorFromMemory();};$('#cancel-edit').onclick=cancelEdit;
}
function renderEditorFromMemory(){const e=clone(editor);localStorage.setItem(key('edit:'+e.id),JSON.stringify(e));renderEditor();}
function cancelEdit(){if(!editor)return;localStorage.removeItem(key('edit:'+editor.id));editor=null;renderEditor();$('#save-state').textContent='已取消本次编辑';}
function saveEditor(){if(editorSavePromise)return editorSavePromise;editorSavePromise=saveEditorNow().finally(()=>{editorSavePromise=null;});return editorSavePromise;}
async function saveEditorNow(){
 if(!editor?.dirty)return;if(editor.paused)throw new Error('请先继续编辑。');const e=clone(editor);
 await transaction(root=>{const n=indexTree(root).nodes.get(e.id);if(!n||n.text!==e.base.text||n.meta?.type!==e.base.type||n.meta?.role!==e.base.role)throw new Error('此节点已被其他操作修改。你的草稿已保留，请查看最新内容后重试。');n.text=e.values.text;if(n.kind==='slide')n.meta.role=e.values.role;if(n.kind==='block')n.meta.type=e.values.type;return n.id;},'编辑脑图节点');
 localStorage.removeItem(key('edit:'+e.id));editor=null;renderEditor();$('#save-state').textContent='节点已保存';
}
function editSelected(){renderEditor();$('#edit-text').focus();$('#edit-text').select();}
async function structural(fn,label){await saveEditor();const result=await transaction(fn,label);renderMap();locate(selectedId);return result;}
$('#add-child').onclick=()=>structural(root=>{const id=createChild(root,selectedId);for(let n=indexTree(root).parents.get(id);n;n=indexTree(root).parents.get(n.id))collapsed.delete(n.id);return id;},'新增子主题').then(editSelected).catch(fail);
$('#add-sibling').onclick=()=>structural(root=>createSibling(root,selectedId),'新增同级主题').then(editSelected).catch(fail);
$('#add-slide').onclick=()=>structural(root=>createChild(root,'deck'),'新增页面').then(editSelected).catch(fail);
$('#rename').onclick=editSelected;
function modal(title,html){$('#modal-title').textContent=title;$('#modal-body').innerHTML=html;$('#modal-body').oninput=null;if(!$('#modal').open)$('#modal').showModal();}
$('#close-modal').onclick=()=>$('#modal').close();
$('#add-field').onclick=()=>{let n=currentNode();while(n&&!['slide','block'].includes(n.kind))n=index.parents.get(n.id);if(!n)return notify('请选择页面或内容块。');const id=n.id,fields=n.kind==='slide'?['conclusion','evidence']:['body','evidence','data'];modal('添加内容字段',fields.map(f=>`<button data-field="${f}">${NODE_NAMES[f]}</button>`).join(''));$('#modal-body').querySelectorAll('[data-field]').forEach(el=>el.onclick=()=>structural(root=>addField(root,id,el.dataset.field),'添加内容字段').then(()=>{$('#modal').close();editSelected();}).catch(fail));};
$('#delete').onclick=()=>{const n=currentNode();if(n.kind==='deck')return notify('中心主题不能删除。');modal('删除节点',`<p>删除“${esc(n.text.slice(0,80)||NODE_NAMES[n.kind])}”及其所有子分支？此操作可撤销。</p><button id="delete-confirm" class="danger">确认删除</button><button id="delete-cancel">取消</button>`);$('#delete-cancel').onclick=()=>$('#modal').close();$('#delete-confirm').onclick=()=>{if(editor?.id===n.id){localStorage.removeItem(key('edit:'+editor.id));editor=null;}transaction(root=>removeNode(root,n.id),'删除脑图分支').then(()=>{$('#modal').close();locate(selectedId);}).catch(fail);};};
$('#duplicate').onclick=()=>structural(root=>duplicateBranch(root,selectedId),'复制脑图分支').catch(fail);
$('#slides').onclick=e=>{const el=e.target.closest('[data-slide]');if(el){collapsed.delete('s:'+el.dataset.slide);locate('s:'+el.dataset.slide);}};
$('#search-results').onclick=e=>{const el=e.target.closest('[data-locate]');if(el)locate(el.dataset.locate);};
$('#search').oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>{renderSearch();renderMap();},120);};
$('#map-nodes').onclick=e=>{const fold=e.target.closest('[data-fold]');if(fold){collapsed.has(fold.dataset.fold)?collapsed.delete(fold.dataset.fold):collapsed.add(fold.dataset.fold);renderMap();saveView();return;}const el=e.target.closest('[data-node]');if(el){select(el.dataset.node);$('#map-viewport').focus({preventScroll:true});}};
$('#map-nodes').ondblclick=e=>{const el=e.target.closest('[data-node]');if(el){select(el.dataset.node);editSelected();}};
$('#map-nodes').oncontextmenu=e=>{const el=e.target.closest('[data-node]');if(!el)return;e.preventDefault();select(el.dataset.node);const menu=$('#context-menu');menu.innerHTML=[['rename','编辑节点  F2'],['add-child','新增子主题  Tab'],['add-sibling','新增同级  Enter'],['duplicate','复制分支  Ctrl+D'],['focus','聚焦分支'],['ask-ai','AI 修改'],['delete','删除分支  Del']].map(([id,label])=>`<button data-command="${id}">${label}</button>`).join('');menu.style.left=Math.min(e.clientX,innerWidth-190)+'px';menu.style.top=Math.min(e.clientY,innerHeight-290)+'px';menu.hidden=false;};
$('#context-menu').onclick=e=>{const cmd=e.target.closest('[data-command]')?.dataset.command;$('#context-menu').hidden=true;if(cmd)$('#'+cmd).click();};
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#context-menu'))$('#context-menu').hidden=true;});
$('#map-nodes').ondragstart=e=>{const el=e.target.closest('[data-node]');if(!el)return;dragging=true;e.dataTransfer.setData('text/plain',el.dataset.node);e.dataTransfer.effectAllowed='move';};
$('#map-nodes').ondragover=e=>{const el=e.target.closest('[data-node]');if(!el)return;e.preventDefault();for(const n of $('#map-nodes').children)n.classList.remove('drag-over','drop-before','drop-after');const r=el.getBoundingClientRect(),ratio=(e.clientY-r.top)/r.height;el.dataset.dropPosition=ratio<.22?'before':ratio>.78?'after':'child';if(el.dataset.kind==='slide'&&index.nodes.get(e.dataTransfer.getData('text/plain'))?.kind==='slide')el.dataset.dropPosition='after';el.classList.add(el.dataset.dropPosition==='child'?'drag-over':'drop-'+el.dataset.dropPosition);};
$('#map-nodes').ondrop=e=>{e.preventDefault();const el=e.target.closest('[data-node]'),id=e.dataTransfer.getData('text/plain');dragging=false;if(!el)return;let position=el.dataset.dropPosition||'child';if(index.nodes.get(id)?.kind==='slide'&&el.dataset.kind==='slide'&&position==='child')position='after';structural(root=>moveNode(root,id,el.dataset.node,position),'拖动调整脑图结构').catch(fail);};
$('#map-nodes').ondragend=()=>{dragging=false;renderMap();};
$('#map-viewport').addEventListener('pointerdown',e=>{if(e.target.closest('[data-node]')||e.button!==0)return;pan={id:e.pointerId,x:e.clientX,y:e.clientY,bx:view.x,by:view.y};e.currentTarget.setPointerCapture(e.pointerId);e.currentTarget.classList.add('panning');e.currentTarget.focus();});
$('#map-viewport').addEventListener('pointermove',e=>{if(!pan)return;view.x=pan.bx+e.clientX-pan.x;view.y=pan.by+e.clientY-pan.y;applyView();});
const finishPan=()=>{pan=null;$('#map-viewport').classList.remove('panning');if(project)saveView();};$('#map-viewport').addEventListener('pointerup',finishPan);$('#map-viewport').addEventListener('pointercancel',finishPan);
$('#map-viewport').addEventListener('wheel',e=>{e.preventDefault();if(e.shiftKey){view.x-=e.deltaX||e.deltaY;view.y-=e.deltaX?e.deltaY:0;applyView();saveView();}else{const r=e.currentTarget.getBoundingClientRect(),delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?r.height:1);zoom(Math.exp(-Math.max(-500,Math.min(500,delta))*.002),{x:e.clientX-r.left,y:e.clientY-r.top});}},{passive:false});
$('#zoom-in').onclick=()=>zoom(1.2);$('#zoom-out').onclick=()=>zoom(1/1.2);$('#zoom-reset').onclick=()=>zoom(1/view.k);$('#fit').onclick=fit;
$('#focus').onclick=()=>{focusId=selectedId;collapsed.delete(focusId);renderMap();fit();};$('#all').onclick=()=>{focusId='deck';renderMap();fit();};
$('#collapse-all').onclick=()=>{focusId='deck';collapsed=defaultCollapsed(tree);renderMap();fit();saveView();};$('#expand-all').onclick=()=>{collapsed.clear();renderMap();fit();saveView();};
async function historyAction(redo=false){
 await mutationQueue;if(editorSavePromise)await editorSavePromise;
 if(editor?.[redo?'redo':'undo'].length){const source=editor[redo?'redo':'undo'],dest=editor[redo?'undo':'redo'];dest.push(clone(editor.values));editor.values=source.pop();editor.dirty=JSON.stringify(editor.values)!==JSON.stringify(editor.base);stash();renderEditorFromMemory();$('#edit-text').focus();return;}
 stash();editor=null;await operation('action',{action:redo?'redo':'undo'});renderEditor();
}
$('#undo').onclick=()=>historyAction().catch(fail);$('#redo').onclick=()=>historyAction(true).catch(fail);
$('#save').onclick=async()=>{try{await saveEditor();await operation('action',{action:'checkpoint',label:'脑图草稿 · '+new Date().toLocaleString()});$('#save-state').textContent='草稿已保存到本机';notify('草稿、Markdown 与关键版本均已保存。');}catch(e){fail(e);}};
$('#history').onclick=()=>{modal('草稿与确认版本',`<p class="hint">恢复版本可撤销。原始 AI 草稿始终保留。</p><div class="version-row"><span>最初内容稿</span><button data-restore="original">恢复</button></div>${project.checkpoints.slice().reverse().map(v=>`<div class="version-row"><span>${esc(v.label)}<br>${esc(new Date(v.createdAt).toLocaleString())}</span><button data-restore="${v.id}">恢复</button></div>`).join('')}`);$('#modal-body').querySelectorAll('[data-restore]').forEach(el=>el.onclick=()=>operation('action',{action:'restore',id:el.dataset.restore}).then(()=>{$('#modal').close();editor=null;renderEditor();}).catch(fail));};
function download(name,text,mime){const blob=text instanceof Blob?text:new Blob([text],{type:mime}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
$('#markdown').onclick=async()=>{try{await saveEditor();const keyName=key('markdown-draft'),saved=localStorage.getItem(keyName),initial=treeToMarkdown(tree);modal('结构化 Markdown · 与脑图双向编辑',`<p class="hint">可直接编辑标题和缩进分支；元数据注释保留稳定 ID、数据和 PPT 内容角色。也支持导入 # 主题 / ## 页面 / ### 内容块 / 缩进列表的普通 Markdown。应用前会校验，所有修改可撤销。</p><textarea id="markdown-text" class="markdown-editor">${esc(saved||initial)}</textarea><div id="markdown-check" class="hint"></div><button id="markdown-apply" class="primary">校验并应用到脑图</button><button id="markdown-download">导出 .md</button><button id="markdown-import">导入 .md</button><button id="markdown-pause">暂存并关闭</button><button id="markdown-cancel">放弃本次草稿</button><input id="markdown-file" type="file" accept=".md,.markdown,.txt" hidden>`);const text=$('#markdown-text');text.oninput=()=>localStorage.setItem(keyName,text.value);
 $('#markdown-pause').onclick=()=>{localStorage.setItem(keyName,text.value);$('#modal').close();notify('Markdown 草稿已暂存。');};$('#markdown-cancel').onclick=()=>{localStorage.removeItem(keyName);$('#modal').close();};$('#markdown-download').onclick=()=>download('content-mindmap.md',text.value,'text/markdown;charset=utf-8');$('#markdown-import').onclick=()=>$('#markdown-file').click();$('#markdown-file').onchange=async e=>{const f=e.target.files[0];if(f.size>4*1024*1024)return notify('文件超过 4 MB。');text.value=await f.text();text.dispatchEvent(new Event('input'));};$('#markdown-apply').onclick=async()=>{try{const draft=markdownToTree(text.value,project.current),doc=treeToDocument(draft);$('#markdown-check').textContent='校验通过：'+doc.slides.length+' 页，'+doc.slides.reduce((v,s)=>v+s.blocks.length,0)+' 个内容块。';await operation('markdown',{markdown:text.value});localStorage.removeItem(keyName);$('#modal').close();editor=null;renderEditor();notify('Markdown 已应用，所有修改可撤销。');}catch(e){$('#markdown-check').textContent=e.message;}};
 }catch(e){fail(e);}};
$('#export').onclick=()=>{modal('导出内容脑图',`<p class="hint">Markdown / JSON 包含整套完整内容；SVG / PNG 导出当前展开的分支视图。不会包含编辑按钮。</p><button id="export-md">Markdown .md</button><button id="export-json">内容 JSON</button><button id="export-svg">脑图 SVG</button><button id="export-png">脑图 PNG</button>`);$('#export-md').onclick=()=>download('content-mindmap.md',treeToMarkdown(tree),'text/markdown;charset=utf-8');$('#export-json').onclick=()=>download('content-plan.json',JSON.stringify(project.current,null,2),'application/json');$('#export-svg').onclick=()=>download('content-mindmap.svg',mindmapSvg(layout),'image/svg+xml');$('#export-png').onclick=async()=>{try{const svg=mindmapSvg(layout),url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'})),img=new Image();await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=url;});const factor=Math.min(2,10000/layout.width,10000/layout.height,Math.sqrt(24000000/(layout.width*layout.height))),canvas=document.createElement('canvas');canvas.width=Math.ceil(layout.width*factor);canvas.height=Math.ceil(layout.height*factor);canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);URL.revokeObjectURL(url);canvas.toBlob(blob=>{if(blob)download('content-mindmap.png',blob);else notify('PNG 导出失败，请导出 SVG。');});}catch{notify('PNG 导出失败，请使用 SVG。');}};};
$('#brief').onclick=()=>{const b=project.current.brief||{};modal('汇报需求 · 已在 Agent 对话中明确',`<p class="hint">首次需求访谈应在打开脑图前完成，此处只读查看。需要更改受众、场合或首要要求时，请回到 Agent 对话，明确修改方向后重新策划；不会在脑图里再启动访谈。</p>${[['audience','受众'],['occasion','场合'],['priority','最重要要求'],['decisionGoal','期望判断 / 行动'],['duration','时长']].map(([k,l])=>`<div class="version-row"><strong>${l}</strong><span>${esc(b[k]||'未提供')}</span></div>`).join('')}`);};
$('#shortcuts').onclick=()=>modal('快捷键与操作',`<div class="shortcut-grid">${[['Tab','新增子主题'],['Enter','新增同级节点'],['F2 / 双击','编辑节点；Ctrl+Enter 保存'],['Delete / Backspace','删除节点及分支（先确认）'],['Ctrl/Cmd+Z','撤销；节点输入草稿优先'],['Ctrl/Cmd+Shift+Z / Ctrl+Y','重做'],['Ctrl/Cmd+S','保存草稿与关键版本'],['Ctrl/Cmd+F','搜索和定位节点'],['Ctrl/Cmd+D','复制分支'],['方向键','导航、展开 / 折叠分支'],['Ctrl+Alt+↑ / ↓','调整同级节点顺序'],['Alt+→ / Alt+←','正文子要点缩进 / 取消缩进'],['鼠标滚轮 / 工具栏 ±','默认缩放画布；Shift+滚轮横向平移'],['拖动空白区域','平移；Esc 取消当前平移'],['拖动节点到其他节点','上沿前插、下沿后插、中间作为子节点；页面 / 内容块 / 子要点遵守各自层级'],['Escape','取消当前编辑或关闭菜单']].map(([k,v])=>`<kbd>${k}</kbd><span>${v}</span>`).join('')}</div>`);
function renderState(){
 if(!project)return;$('#undo').disabled=busy||(!status.canUndo&&!editor?.undo.length);$('#redo').disabled=busy||(!status.canRedo&&!editor?.redo.length);$('#pause-all').textContent=project.workspacePaused?'继续任务':'暂停任务';const active=project.generations.some(g=>['queued','running','paused'].includes(g.status));$('#generate').disabled=!status.canGenerate||!status.briefReady||active||busy||project.workspacePaused;$('#confirm-page').disabled=!currentSlide();$('#ask-ai').disabled=busy||project.workspacePaused;
 const g=project.generations.at(-1),dismissed=g&&diagnostics.isTaskDismissed(g,'generations');$('#generation-state').textContent=!status.briefReady?'需求未完成，请回到 Agent 对话先明确受众 / 场合 / 最重要要求。':g?.status==='failed'&&!dismissed?g.error:active?'生成进度如下，可随时暂停 / 继续 / 取消。':g?.status==='ready'?(g.designFallback?'已生成：完整主题库规则匹配（AI 规划未就绪）。':'已生成并通过浏览器内容实测。'):dismissed?'历史错误提示已清理；可重新生成，未将失败任务标为成功。':status.canGenerate?'内容已确认，可以开始全篇视觉策划与生成。':'脑图调整后，请重新确认相关页面或整套内容。';$('#preview-link').hidden=!g?.previewUrl;if(g?.previewUrl)$('#preview-link').href=g.previewUrl;
 if(g?.status==='failed'&&!dismissed){$('#generation-state').textContent='生成未通过检查，正式内容未被覆盖。';const b=document.createElement('button');b.textContent='查看原因与处理方案';b.onclick=()=>diagnostics.open(`generations:${g.id}:${g.runId||g.failedAt||g.completedAt||''}`);$('#generation-state').append(document.createElement('br'),b);}
 const panel=$('#generation-progress');panel.hidden=!g||dismissed;if(g&&!dismissed){const percent=g.status==='ready'?100:Math.max(0,Math.min(99,g.progress?.percent||0)),signature=g.id+':'+g.runId+':'+g.status;if(panel.dataset.taskState!==signature){panel.dataset.taskState=signature;panel.innerHTML=`<strong></strong><progress max="100" aria-label="PPT 生成进度"></progress><p></p><div>${taskButtons(g,'generations')}</div>${g.status==='paused'?'<small>继续后从安全步骤重新执行，正式内容不会被覆盖。</small>':''}`;}panel.querySelector('strong').textContent=`PPT 生成 · ${labels[g.status]||g.status} · ${percent}%`;panel.querySelector('progress').value=percent;panel.querySelector('p').textContent=g.progress?.detail||'正在准备全篇内容与版式匹配';}
}
function taskButtons(t,collection){return `${['running','queued','pending'].includes(t.status)?`<button data-task="${t.id}" data-collection="${collection}" data-action="pause">暂停</button>`:''}${['paused','failed','cancelled','pending'].includes(t.status)?`<button data-task="${t.id}" data-collection="${collection}" data-action="resume">继续</button>`:''}${['running','queued','pending','paused','proposed'].includes(t.status)?`<button data-task="${t.id}" data-collection="${collection}" data-action="cancel">取消</button>`:''}`;}
function renderActivity(){
 const tasks=[...project.aiTasks.map(t=>({...t,collection:'aiTasks',caption:t.repair?.kind==='split'?'AI 拆页候选':t.repair?.kind==='refine'?'AI 精炼候选':'AI 内容修改'})),...project.generations.map(t=>({...t,collection:'generations',caption:'PPT 生成'}))].filter(t=>['queued','running','paused','failed','pending','proposed'].includes(t.status)&&!diagnostics.isTaskDismissed(t,t.collection)).slice(-4);
 $('#activity').innerHTML=tasks.map(t=>`<div class="activity-card"><div class="activity-head"><strong>${t.caption} · ${labels[t.status]} · ${Math.max(0,Math.min(100,t.progress?.percent||0))}%</strong><div class="activity-buttons">${taskButtons(t,t.collection)}</div></div><div>${esc(t.error||t.progress?.detail||'等待执行')}</div><div class="activity-progress"><i data-progress="${Math.max(0,Math.min(100,t.progress?.percent||0))}"></i></div></div>`).join('');
 $('#activity').querySelectorAll('[data-progress]').forEach(el=>el.style.width=el.dataset.progress+'%');
 tasks.forEach((t,i)=>{const buttons=$('#activity').children[i]?.querySelector('.activity-buttons');if(t.status==='failed'){const b=document.createElement('button');b.textContent='查看问题 / 处理';b.onclick=()=>diagnostics.open(`${t.collection}:${t.id}:${t.runId||t.failedAt||t.completedAt||''}`);buttons?.append(b);}if(t.status==='proposed'){const b=document.createElement('button');b.textContent='预览候选';b.onclick=()=>{taskId=t.id;renderAi();$('#view-proposal').click();};buttons?.append(b);}});
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-task][data-action]');if(b)controlOperation('task/control',{id:b.dataset.task,collection:b.dataset.collection,action:b.dataset.action}).catch(fail);});
$('#pause-all').onclick=()=>controlOperation('workspace/control',{action:project.workspacePaused?'resume':'pause'}).catch(fail);$('#cancel-all').onclick=()=>controlOperation('workspace/control',{action:'cancel'}).catch(fail);
function scopeForNode(){
 const n=currentNode();if(n.kind==='deck')return {kind:'deck'};if(n.kind==='slide')return {kind:'slide',slideId:n.slideId};if(n.kind==='block')return {kind:'selection',slideId:n.slideId,blockIds:[n.blockId]};
 const s=currentSlide(),b=s?.blocks.find(b=>b.blockId===n.blockId);let field=n.blockId?(n.kind==='evidence'?'blockEvidence':'block'):n.kind,value=n.blockId?(field==='blockEvidence'?b.evidence:b.text):s[field];
 if(n.kind==='data')throw new Error('结构化数据请用当前页面范围修改，并明确授权数字变更。');if(!value)throw new Error('空节点请先填写内容。');
 let start=0,end=value.length;if(n.kind==='detail'){start=value.indexOf(n.text);if(start<0||start!==value.lastIndexOf(n.text)||!n.text)throw new Error('此要点存在重复文本，请选择整个内容块进行修改。');end=start+n.text.length;}
 return {kind:'selection',slideId:n.slideId,range:{field,...(n.blockId?{blockId:n.blockId}:{}),start,end}};
}
function renderAi(){const t=project.aiTasks.find(t=>t.id===taskId),dismissed=t&&diagnostics.isTaskDismissed(t,'aiTasks');proposalId=project.proposals.findLast(p=>p.taskId===taskId&&p.status==='pending')?.id;$('#proposal-actions').hidden=!proposalId;$('#selection-info').textContent=t?'当前会话范围已锁定：'+(t.scope.kind==='deck'?'整套结构':t.scope.kind==='slide'?'当前页面':'选中内容'):'已选：'+NODE_NAMES[currentNode().kind]+' · '+currentNode().text.slice(0,70);$('#ai-state').textContent=dismissed?'历史错误提示已清理；任务记录仍保留，可重新发起修改。':t?(labels[t.status]+'\n'+(t.error||t.progress?.detail||'')):'自动桥接会立即执行；修改后脑图自动刷新，已应用修改可撤销。整套结构修改需先接受候选。';$('#ai-controls').innerHTML=t&&!dismissed?taskButtons(t,'aiTasks'):'';$('#auto-apply').disabled=$('#scope').value==='deck'||currentNode().kind==='deck';}
$('#scope').onchange=renderAi;
$('#ask-ai').onclick=async()=>{try{await saveEditor();const prompt=$('#prompt').value.trim();if(!prompt)return notify('请填写修改要求。');let scope=$('#scope').value==='node'?scopeForNode():$('#scope').value==='deck'?{kind:'deck'}:{kind:'slide',slideId:currentSlide()?.slideId};if(scope.kind==='slide'&&!scope.slideId)throw new Error('请先选择页面分支。');const t=project.aiTasks.find(t=>t.id===taskId),options={applyMode:$('#auto-apply').checked&&scope.kind!=='deck'?'auto':'proposal',preserveNumbers:$('#protect-numbers').checked};const result=t&&['failed','proposed'].includes(t.status)?await operation('ai/refine',{taskId,prompt,...options}):await operation('ai/request',{scope,prompt,bridge:$('#ai-mode').value!=='provider',execution:$('#ai-mode').value==='manual'?'manual':'auto',...options});taskId=result.project.aiTasks.at(-1).id;$('#prompt').value='';renderAi();}catch(e){fail(e);}};
$('#view-proposal').onclick=()=>{const p=project.proposals.find(p=>p.id===proposalId),t=project.aiTasks.find(t=>t.id===p?.taskId);if(!p||!t)return;modal('AI 修改候选 · 接受后写入脑图',`<p>${esc(p.summary)}</p><div class="diff-grid"><div><h3>修改前</h3><pre>${esc(treeToMarkdown(documentToTree(t.baseDocument)))}</pre></div><div><h3>候选</h3><pre>${esc(treeToMarkdown(documentToTree(p.candidate)))}</pre></div></div><button id="modal-accept" class="primary">接受候选</button><button id="modal-reject">拒绝</button>`);$('#modal-accept').onclick=()=>decide(true);$('#modal-reject').onclick=()=>decide(false);};
async function decide(accept){try{await operation('proposal/decide',{proposalId,accept});$('#modal').close();taskId=null;renderAi();}catch(e){fail(e);}}$('#accept').onclick=()=>decide(true);$('#reject').onclick=()=>decide(false);
$('#confirm-page').onclick=()=>saveEditor().then(async()=>{const id=currentSlide().slideId;assertContentReady(project.current,{slideId:id});if(await capacity.beforeConfirm(id))await operation('action',{action:'confirm',slideId:id});}).catch(fail);$('#confirm-all').onclick=()=>saveEditor().then(async()=>{assertContentReady(project.current);if(await capacity.beforeConfirm())await operation('action',{action:'confirm'});}).catch(fail);
$('#compile-check').onclick=()=>saveEditor().then(()=>api('compile-check',{})).then(r=>modal('全篇内容与版式匹配预检',`<p class="hint">脑图只确认内容与层级，不锁定最终模板。生成时会检索完整华为主题库并统一匹配版式，保留全部正文、来源及真实数据。</p>${r.plans.map((p,i)=>`<div class="version-row"><span>第 ${i+1} 页 · ${esc(p.layout)}<br><small>${esc(p.plan?.reason||'固定封面 / 章节 / 导入版式')}</small></span></div>`).join('')}`)).catch(fail);
$('#generate').onclick=()=>saveEditor().then(async()=>{if(await capacity.beforeConfirm())await operation('generate',{planner:$('#ai-mode').value==='manual'?'rules':$('#ai-mode').value});}).catch(fail);
$('#settings').onclick=()=>{modal('模型与 Agent 设置','<button id="choose-agent">Agent 桥接</button><button id="choose-model">模型服务</button><div id="config-body"></div>');$('#choose-agent').onclick=agentSettings;$('#choose-model').onclick=modelSettings;agentSettings();};
async function agentSettings(){try{const c=await api('bridge');$('#config-body').innerHTML=`<p class="hint">继承本地 Agent 已配置的模型与登录状态。当前：${esc(c.available?c.detectedKind:c.error)}</p><form id="agent-form"><label>执行器<select name="kind">${[['auto','自动检测（优先 OpenCode）'],['opencode','OpenCode'],['claude','Claude Code'],['json-worker','标准 JSON Worker']].map(([k,v])=>`<option value="${k}" ${c.kind===k?'selected':''}>${v}</option>`).join('')}</select></label><label>可执行文件绝对路径（可留空自动检测）<input name="command" value="${esc(c.command)}"></label><label>模型（留空使用现有配置）<input name="model" value="${esc(c.model)}"></label><label>参数 JSON 数组<textarea name="args">${esc(JSON.stringify(c.args))}</textarea></label><label>超时毫秒<input name="timeoutMs" type="number" value="${c.timeoutMs}"></label><button class="primary">保存</button><p id="config-result" class="hint"></p></form>`;$('#agent-form').onsubmit=async e=>{e.preventDefault();try{const data=Object.fromEntries(new FormData(e.target));data.args=JSON.parse(data.args);const r=await api('bridge',data);$('#config-result').textContent=r.available?'执行器就绪：'+r.detectedKind:r.error;}catch(e){$('#config-result').textContent=e.message;}};}catch(e){fail(e);}}
async function modelSettings(){try{const c=await api('model');$('#config-body').innerHTML=`<p class="hint">密钥仅保存在本地服务端，已配置：${c.hasApiKey?'是':'否'}。</p><form id="model-form">${[['baseUrl','Base URL',c.baseUrl],['model','Model',c.model],['apiKey','API Key（留空保留）',''],['temperature','Temperature',c.temperature],['maxTokens','最大输出 Token',c.maxTokens],['timeoutMs','超时毫秒',c.timeoutMs]].map(([k,l,v])=>`<label>${l}<input name="${k}" value="${esc(v)}" type="${k==='apiKey'?'password':'text'}"></label>`).join('')}<button class="primary">保存</button><button id="model-test" type="button">保存并测试</button><p id="config-result" class="hint"></p></form>`;const save=async test=>{try{await api('model',Object.fromEntries(new FormData($('#model-form'))));$('#model-form').elements.apiKey.value='';$('#config-result').textContent=test?(await api('model/test',{})).message:'已保存。';}catch(e){$('#config-result').textContent=e.message;}};$('#model-form').onsubmit=e=>{e.preventDefault();save(false);};$('#model-test').onclick=()=>save(true);}catch(e){fail(e);}}
document.addEventListener('keydown',e=>{
 const typing=['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName),mod=e.ctrlKey||e.metaKey;
 if(e.key==='Escape'){if($('#diagnostics-dialog').open||$('#modal').open)return;if(pan){view.x=pan.bx;view.y=pan.by;finishPan();applyView();}$('#context-menu').hidden=true;if(editor?.dirty)cancelEdit();return;}
 if(mod&&e.key.toLowerCase()==='s'){e.preventDefault();$('#save').click();return;}
 if(mod&&e.key==='Enter'&&document.activeElement?.id==='edit-text'){e.preventDefault();saveEditor().catch(fail);return;}
 if($('#diagnostics-dialog').open)return;
 if(!$('#modal').open&&mod&&e.key.toLowerCase()==='f'){e.preventDefault();$('#search').focus();return;}
 if(document.activeElement?.id==='edit-text'&&mod&&['z','y'].includes(e.key.toLowerCase())){e.preventDefault();historyAction(e.shiftKey||e.key.toLowerCase()==='y').catch(fail);return;}
 if(typing)return;if($('#modal').open)return;
 if(mod&&['z','y'].includes(e.key.toLowerCase())){e.preventDefault();historyAction(e.shiftKey||e.key.toLowerCase()==='y').catch(fail);return;}
 if(mod&&e.key.toLowerCase()==='f'){e.preventDefault();$('#search').focus();return;}
 if(mod&&e.key.toLowerCase()==='d'){e.preventDefault();$('#duplicate').click();return;}
 if(e.ctrlKey&&e.altKey&&['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();structural(root=>shiftNode(root,selectedId,e.key==='ArrowUp'?-1:1),'调整同级顺序').catch(fail);return;}
 if(e.altKey&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();structural(root=>indentNode(root,selectedId,e.key==='ArrowLeft'),'调整子要点层级').catch(fail);return;}
 if(e.key==='Tab'){e.preventDefault();if(e.shiftKey)structural(root=>indentNode(root,selectedId,true),'取消缩进').catch(fail);else $('#add-child').click();return;}
 if(e.key==='Enter'){e.preventDefault();$('#add-sibling').click();return;}if(e.key==='F2'){e.preventDefault();editSelected();return;}if(['Delete','Backspace'].includes(e.key)){e.preventDefault();$('#delete').click();return;}
 const visible=layout.nodes.map(n=>n.id),at=visible.indexOf(selectedId),n=currentNode();
 if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();locate(visible[Math.max(0,Math.min(visible.length-1,at+(e.key==='ArrowUp'?-1:1)))],{center:false});}
 if(e.key==='ArrowRight'){e.preventDefault();if(collapsed.has(n.id)){collapsed.delete(n.id);renderMap();saveView();}else if(n.children.length)locate(n.children[0].id,{center:false});}
 if(e.key==='ArrowLeft'){e.preventDefault();if(n.children.length&&!collapsed.has(n.id)){collapsed.add(n.id);renderMap();saveView();}else if(index.parents.get(n.id))locate(index.parents.get(n.id).id,{center:false});}
 if(e.key==='Home'){e.preventDefault();focusId='deck';locate('deck');}if(e.key==='End'){e.preventDefault();locate(visible.at(-1));}
});
window.addEventListener('beforeunload',stash);new ResizeObserver(()=>applyView()).observe($('#map-viewport'));
addEventListener('workbench-session-connected',async()=>{try{absorb(await api('project'));await session.checkRuntime();}catch(e){fail(e);}});
try{absorb(await api('project'));session.checkRuntime();$('#save-state').textContent='已从本机恢复';if(!status.briefReady)notify('此旧项目缺少需求记录：请先回到 Agent 对话补齐访谈，再重新打开脑图。不会在此页面启动访谈。',true);}catch(e){fail(e);}
let connectionLost=false;
setInterval(async()=>{if(!project||busy||fetching||dragging||pan)return;fetching=true;try{const r=await api('project');if(r.project.revision!==project.revision||r.project.runtimeStateRevision!==project.runtimeStateRevision)absorb(r);if(connectionLost){connectionLost=false;notify('工作台连接已恢复。');}}catch(e){if(!connectionLost){connectionLost=true;fail(e);}}finally{fetching=false;}},1000);
