import React from 'react';
import {useSlideViewModel} from '../view-model/context.jsx';
import {PROGRESSIVE_HEADER,PROGRESSIVE_BODY} from './semantic-content-contracts.mjs';

const style = `
.hw-content.progressive-canvas{
  --red:#c7000b;--red-dark:#a80009;--red-soft:#fff1f1;--ink:#181818;--text:#333333;--muted:#6f7378;
  --line:#dcdfe3;--soft:#f5f6f7;--soft-2:#eceef0;--source:#888d92;--art-mid:#c5cad0;--art-dark:#8c929a;
  position:relative;width:1280px;height:720px;overflow:hidden;box-sizing:border-box;background:#ffffff!important;
  color:var(--text);font-family:Arial,"Microsoft YaHei",sans-serif
}
.progressive-canvas *{box-sizing:border-box;font-style:normal}
.progressive-canvas h1,.progressive-canvas h2,.progressive-canvas p{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}
.progressive-canvas h1{font-size:34px;line-height:1.25;letter-spacing:-.02em;font-weight:700;color:var(--ink)}
.progressive-lead{font-size:18px;line-height:1.45;color:#60656b}
.progressive-source{display:flex;align-items:flex-start;justify-content:flex-end;flex-direction:column;color:var(--source);font-size:12px;line-height:1.4}
.progressive-card{--card-inset:20px;--head-pad:12px;--body-pad:16px;display:flex;flex-direction:column;border:1px solid var(--line);border-radius:3px;background:var(--soft)}
.progressive-card[data-compact=true]{--card-inset:12px;--head-pad:6px;--body-pad:9px}
.progressive-card h2{flex:none;padding:var(--head-pad) var(--card-inset);border-bottom:1px solid var(--line);background:linear-gradient(135deg,#f2f2f2,#d9d9d9);font-size:19px;line-height:24px;font-weight:700;color:#4d4d4d;border-radius:2px 2px 0 0}
.progressive-card-content{flex:1;display:flex;flex-direction:column;gap:7px;padding:var(--body-pad) var(--card-inset);color:var(--text)}
.progressive-card-copy{display:flex;flex-direction:column;gap:7px}
.progressive-card p{flex:none;font-size:17px;line-height:1.45}
.progressive-card p[data-content-field=evidence]{margin-top:auto;padding-top:8px;border-top:1px solid var(--line);color:var(--muted);font-size:12px;line-height:17px}
.progressive-card .progressive-metric{font-size:25px;font-weight:700;line-height:1.22;color:var(--red)}
.progressive-card[data-focus=true]{border-top:3px solid var(--red)}
.progressive-card[data-focus=true] .progressive-metric{font-size:42px}
.progressive-canvas[data-palette=accent][data-hero=false] .progressive-card[data-focus=true] h2{background:var(--red);color:#ffffff;border-bottom-color:var(--red-dark)}
.progressive-canvas[data-palette=dark][data-hero=false] .progressive-card[data-focus=true]{background:var(--ink);border-color:var(--ink);border-top-color:var(--red)}
.progressive-canvas[data-palette=dark][data-hero=false] .progressive-card[data-focus=true] h2{background:var(--ink);color:#ffffff;border-bottom-color:#55595e}
.progressive-canvas[data-palette=dark][data-hero=false] .progressive-card[data-focus=true] .progressive-card-content{color:#d5d7da}
.progressive-canvas[data-palette=dark][data-hero=false] .progressive-card[data-focus=true] p[data-content-field=evidence]{color:#d5d7da;border-top-color:#55595e}
.progressive-canvas[data-palette=dark][data-hero=false] .progressive-card[data-focus=true] .progressive-metric{color:#ffffff}
.progressive-canvas[data-hero=true] .progressive-card{background:rgba(255,255,255,.94);border-top:1px solid var(--line);border-left:3px solid var(--red)}
.progressive-canvas[data-hero=true] .progressive-card-copy{margin-block:auto}
.progressive-canvas[data-hero=true] .progressive-card h2{padding:0;border:0;background:transparent;color:var(--ink)}
.progressive-canvas[data-hero=true] .progressive-card p[data-content-field=evidence]{margin-top:0}
.progressive-canvas[data-hero=true][data-palette=accent] .progressive-card[data-focus=true] h2{color:var(--red)}
.progressive-art{margin:0;overflow:hidden;border:1px solid var(--line);border-radius:3px;background:var(--soft)}
.progressive-art[data-placement=full]{border-width:1px 0;border-radius:0}
.progressive-art img,.progressive-art svg{display:block;width:100%;height:100%;object-fit:cover}
.progressive-art [data-progressive-slot]{position:absolute;inset:0;overflow:hidden;cursor:pointer}
.progressive-art [data-progressive-default]{height:100%}
.progressive-art [data-progressive-clear]{position:absolute;top:8px;right:8px;z-index:1;display:none;border:1px solid var(--line);border-radius:50%;width:28px;height:28px;background:#ffffff;color:var(--ink);cursor:pointer}
body.preview-panel-open .progressive-art [data-progressive-slot]:has(img) [data-progressive-clear]{display:block}
.progressive-scrim{position:absolute;inset:0;pointer-events:none;background:linear-gradient(90deg,rgba(255,255,255,.96) 0%,rgba(255,255,255,.90) 48%,rgba(255,255,255,.18) 100%)}
.progressive-edge-label{font-size:13px;line-height:1.3;background:#ffffff;padding:2px 4px;transform:translate(-50%,-50%);max-width:148px}
`;
const at=({x,y,w,h})=>({position:'absolute',left:x,top:y,width:w,height:h});
const headers=Object.fromEntries(PROGRESSIVE_HEADER.map(node=>[node.id.slice(5),at(node)]));

function ConceptualArt({motif, placement}) {
  const full=placement==='full',width=full?1280:592;
  const redLine={stroke:'var(--red)',fill:'none',strokeWidth:2};
  return <svg aria-hidden="true" data-conceptual-backdrop={motif || 'horizon'} viewBox={`0 0 ${width} 460`} preserveAspectRatio="xMidYMid meet" style={{pointerEvents:'none'}}>
    <rect width={width} height="460" fill="var(--soft)" />
    <g stroke="var(--line)" strokeWidth="1">
      {[60,120,180,240,300,360,420].map(y=><path key={y} d={`M0 ${y}H${width}`} />)}
      {Array.from({length:Math.floor(width/60)},(_,i)=><path key={i} d={`M${60*(i+1)} 0V460`} />)}
    </g>
    <g transform={full?'translate(669 0)':'translate(16 0)'}>
      {motif==='bridge'?<>
        <path d="M34 310H526M145 340V132M415 340V132" stroke="var(--art-dark)" strokeWidth="3" fill="none" />
        <path d="M34 279Q105 263 145 133Q280 352 415 133Q464 263 526 279" {...redLine} strokeWidth="3.5" />
        {[172,208,244,280,316,352,388].map((x,i)=><path key={x} d={`M${x} 309V${242-Math.round((i-3)**2*9.6)}`} stroke="var(--art-dark)" strokeWidth="1" />)}
        <path d="M34 325H526M104 342H465" stroke="var(--art-mid)" fill="none" />
        <circle cx="145" cy="133" r="5" fill="var(--red)" />
        <circle cx="415" cy="133" r="5" fill="var(--red)" />
      </>:motif==='mountain'?<>
        <path d="M24 358L175 194L227 248L340 92L536 358Z" fill="var(--soft-2)" stroke="var(--art-dark)" strokeWidth="2" />
        <path d="M227 248L340 92L409 186" {...redLine} strokeWidth="3" />
      </>:<>
        {[58,102,148,188].map(r=><circle key={r} cx="302" cy="220" r={r} stroke="var(--art-mid)" fill="none" />)}
        <path d={motif==='orbit'?'M108 310L302 220L430 144L496 278L302 220L204 95':'M101 335L195 268L270 292L369 156L495 100'} {...redLine} strokeWidth="3" />
        {motif==='orbit'&&<circle cx="302" cy="220" r="8" fill="var(--red)" />}
      </>}
    </g>
  </svg>;
}

function Relations({layout, marker}) {
  const edgePoints=edge=>{
    const [a,b]=[edge.from,edge.to].map(id=>layout.nodes.find(n=>n.id===id));
    if(!a||!b)return null;
    const ax=a.x+a.w/2,ay=a.y+a.h/2,bx=b.x+b.w/2,by=b.y+b.h/2,dx=bx-ax,dy=by-ay;
    if(!dx&&!dy)return [ax,ay,bx,by];
    const scale=n=>1/Math.max(Math.abs(dx)/(n.w/2),Math.abs(dy)/(n.h/2));
    return [ax+dx*scale(a),ay+dy*scale(a),bx-dx*scale(b),by-dy*scale(b)];
  };
  const edges=layout.edges.map((edge,i)=>({edge,i,points:edgePoints(edge)})).filter(link=>link.points);
  if(!edges.length&&!layout.radial?.length)return null;
  return <>
    <svg aria-hidden="true" viewBox="0 0 1280 720" style={{position:'absolute',inset:0,width:1280,height:720,pointerEvents:'none'}}>
      <defs><marker id={marker} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10Z" fill="var(--red)"/></marker></defs>
      {(layout.radial||[]).map(edge=>{const [x1,y1,x2,y2]=edgePoints(edge);return <line key={edge.to} {...{x1,y1,x2,y2}} stroke="var(--red)" strokeWidth="1.5"/>;})}
      {edges.map(({edge,i,points:[x1,y1,x2,y2]})=><g key={i} data-relation-id={i} data-relation-from={edge.from} data-relation-to={edge.to} data-relation-kind={edge.kind}><line {...{x1,y1,x2,y2}} stroke="var(--red)" strokeWidth="2" markerEnd={`url(#${marker})`}/></g>)}
    </svg>
    {edges.map(({edge,i,points:[x1,y1,x2,y2]})=>edge.label&&<span key={i} className="hw-edge-label progressive-edge-label" data-relation-id={i} style={{position:'absolute',left:(x1+x2)/2,top:(y1+y2)/2}}>{edge.label}</span>)}
  </>;
}

export function makeProgressiveHuaweiContent(page) {
  return function ProgressiveHuaweiContent({title,lead,closing,cards,layout,palette,archetype,visualPlacement,motif,images,imageCount}){
    const vm=useSlideViewModel(),nodes=layout.nodes.filter(n=>!n.id.startsWith('meta:'));
    const hasVisual=layout.visual?.w>0;
    const visualBox=visualPlacement==='full'?{...PROGRESSIVE_BODY,x:0,w:1280}:layout.visual;
    const img=images?.[0],src=typeof img==='string'?img:img?.src;
    const hero=page.track==='visual';
    const focusId=(nodes.find(node=>node.focus)||(!hero&&palette==='dark'?nodes[0]:null))?.id;
    return <section className="slide hw-content-slide" data-layout={page.layout} data-vm-slide-id={vm.id} data-vm-slide-key={vm.key} data-vm-layout={page.key} data-vm-index={vm.index} data-theme-pack="theme17" data-label={title} data-content-plan="progressive-v1" data-plan-mode={page.track} data-archetype={archetype} style={{background:'#ffffff'}}>
      <div data-prop-controls={JSON.stringify(hasVisual?page.controls:[])} data-prop-defaults={JSON.stringify(page.defaultProps)} style={{position:'absolute',left:0,top:0,width:1920,height:1080,transform:'scale(var(--deck-scale))',transformOrigin:'top left'}}>
        <div className="hw-content progressive-canvas" data-hero={hero} data-palette={palette} style={{transform:'scale(1.5)',transformOrigin:'top left'}}>
          <style>{style}</style>
          {hasVisual&&<figure className="progressive-art" data-placement={visualPlacement} style={at(visualBox)}>
            <div data-progressive-default hidden={imageCount>0&&!!src}><ConceptualArt motif={motif} placement={visualPlacement}/></div>
            <div data-progressive-slot data-dashi-host-image-slot="true" data-dashi-image-index="0" hidden={imageCount<1}>
              {imageCount>0&&src&&<img src={src} alt="" data-dashi-crop={img?.crop?JSON.stringify(img.crop):undefined}/>}
              <button type="button" data-progressive-clear data-editable-skip="true" data-export-exclude="true" aria-label="取消图片">×</button>
            </div>
            {visualPlacement==='full'&&<div aria-hidden="true" className="progressive-scrim"/>}
          </figure>}
          <h1 data-content-field="title" style={headers.title}>{title}</h1>
          {lead&&<p className="progressive-lead" data-content-field="conclusion" style={headers.conclusion}>{lead}</p>}
          <Relations layout={{...layout,nodes:[...nodes,...PROGRESSIVE_HEADER]}} marker={`progressive-arrow-${vm.id}`}/>
          {nodes.map((node,i)=>{
            const card=cards[i],focus=node.id===focusId,charcoal=!hero&&focus&&palette==='dark';
            const label=card.label&&<h2 data-content-field="label">{card.label}</h2>;
            return <article className="progressive-card" key={node.id} data-content-block={node.id} data-block-type={node.type} data-focus={focus} data-compact={node.h<220} style={at(node)}>
              {!hero&&label}
              <div className="progressive-card-content" data-default-text-color={charcoal?'#d5d7da':undefined}>
                <div className="progressive-card-copy">
                  {hero&&label}
                  {card.metric&&<p className="progressive-metric" data-default-text-color={charcoal?'#ffffff':undefined}><span data-content-field="metricValue">{card.value}</span>{card.unit&&<> <span data-content-field="metricUnit">{card.unit}</span></>}</p>}
                  {card.text&&<p data-content-field="text">{card.text}</p>}
                  {card.delta&&<p data-content-field="metricDelta">{card.delta}</p>}
                  {card.detail&&<p data-content-field="metricDetail">{card.detail}</p>}
                  {card.hasBaseline&&<p><span aria-label="基线">↳ </span><span data-content-field="metricBaseline">{card.baseline}</span></p>}
                </div>
                {card.evidence&&<p data-content-field="evidence">{card.evidence}</p>}
              </div>
            </article>;
          })}
          {closing&&<p className="progressive-source" data-content-field="evidence" style={headers.evidence}>{closing}</p>}
          <img className="hw-brand" src="assets/huawei-logo.png" alt="HUAWEI" style={{...at({x:1070.05,y:663.46,w:133.37,h:29.29}),objectFit:'contain'}}/>
        </div>
      </div>
    </section>;
  };
}
