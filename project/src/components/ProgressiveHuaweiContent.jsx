import React from 'react';
import {useSlideViewModel} from '../view-model/context.jsx';

const style = `
.hw-content.progressive-canvas{position:relative;width:1280px;height:720px;overflow:hidden;box-sizing:border-box;background:var(--canvas-bg)!important;color:var(--canvas-ink);font-family:Arial,"Microsoft YaHei",sans-serif}
.progressive-canvas *{box-sizing:border-box;font-style:normal}
.progressive-canvas h1,.progressive-canvas h2,.progressive-canvas p{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}
.progressive-canvas h1{font-size:34px;line-height:1.25;letter-spacing:-.02em;font-weight:700}
.progressive-lead{font-size:21px;line-height:1.35;padding-left:14px;border-left:4px solid var(--canvas-accent)}
.progressive-card{display:flex;flex-direction:column;gap:5px;padding:12px;border:1px solid var(--card-edge);border-radius:6px;background:var(--card-bg);overflow:visible}
.progressive-card h2{font-size:19px;line-height:24px;font-weight:700;color:var(--canvas-ink)}
.progressive-card p{font-size:17px;line-height:1.42}
.progressive-card [data-content-field=evidence]{color:var(--canvas-muted);font-size:12px;line-height:17px}
.progressive-card .progressive-metric{font-size:25px;font-weight:700;line-height:1.22;color:var(--canvas-accent)}
.progressive-card[data-focus=true]{border-top:4px solid var(--canvas-accent)}
.progressive-canvas[data-hero=true] .progressive-card{border-left:3px solid var(--canvas-accent)}
.progressive-canvas[data-archetype=dark-immersive-split] .progressive-card{border-top:3px solid var(--canvas-accent);padding:22px;gap:12px}
.progressive-card[data-focus=true] .progressive-metric{font-size:42px}
.progressive-source{color:var(--canvas-muted);font-size:14px;line-height:1.4}
.progressive-art{margin:0;overflow:hidden;border-radius:8px;background:var(--art-bg)}
.progressive-art[data-placement=full]{border-radius:0}
.progressive-art img,.progressive-art svg{display:block;width:100%;height:100%;object-fit:cover}
.progressive-art [data-progressive-slot]{position:absolute;inset:0;overflow:hidden;cursor:pointer}
.progressive-art [data-progressive-default]{height:100%}
.progressive-art [data-progressive-clear]{position:absolute;top:8px;right:8px;z-index:1;display:none;border:0;border-radius:50%;width:28px;height:28px;background:#fff;color:#222;cursor:pointer}
body.preview-panel-open .progressive-art [data-progressive-slot]:has(img) [data-progressive-clear]{display:block}
.progressive-scrim{position:absolute;inset:0;pointer-events:none;background:linear-gradient(90deg,var(--canvas-scrim) 0%,var(--canvas-scrim) 48%,transparent 100%)}
.progressive-brand{position:absolute;left:1058px;top:652px;width:158px;height:52px;border-radius:4px;background:#fff;pointer-events:none}
.progressive-edge-label{font-size:13px;line-height:1.3;background:var(--canvas-bg);padding:2px 4px;transform:translate(-50%,-50%);max-width:148px}
`;
const palettes = {
  light: ['#ffffff','#171c27','#4c5260','#ffffff','#dbe2ec','#b50016','#e8eef6','rgba(255,255,255,.89)'],
  accent: ['#fff7f8','#211820','#534452','#ffffff','#e5cbd3','#a60024','#eedee6','rgba(255,247,248,.91)'],
  dark: ['#131a27','#f5f7fc','#cad6e8','#1c293d','#40516d','#ff7684','#202e48','rgba(12,20,33,.84)'],
};
const paletteKeys=['bg','ink','muted','card-bg','card-edge','accent','art-bg','scrim'];
const at=({x,y,w,h})=>({position:'absolute',left:x,top:y,width:w,height:h});

function ConceptualArt({motif, placement}) {
  const colors={stroke:'var(--canvas-accent)',fill:'none',strokeWidth:2};
  return <svg aria-hidden="true" data-conceptual-backdrop={motif || 'horizon'} viewBox="0 0 560 450" preserveAspectRatio="xMidYMid slice" style={{pointerEvents:'none'}}>
    <rect x="12" y="12" width="536" height="426" rx="16" fill="none" stroke="var(--card-edge)" />
    {[74,130,186,242,298,354].map(y=><path key={y} d={`M24 ${y}H536`} stroke="var(--card-edge)" opacity=".55" />)}
    {[56,110,164,218,272,326,380,434,488].map(x=><path key={x} d={`M${x} 24V426`} stroke="var(--card-edge)" opacity=".4" />)}
    <g transform={placement==='full'?'translate(95 -8) scale(.92)':undefined}>
      {motif==='bridge'?<>
        <path d="M38 310H522M145 310V140M414 310V140M38 290Q104 260 145 140Q280 360 414 140Q480 265 522 290" {...colors} strokeWidth="4" />
        {[164,203,242,280,318,357,396].map((x,i)=><path key={x} d={`M${x} 310V${264-Math.abs(i-3)**2*9}`} {...colors} opacity=".7" />)}
      </>:motif==='mountain'?<>
        <path d="M24 358L175 194L227 248L340 92L536 358Z" fill="var(--card-edge)" />
        <path d="M24 358L175 194L227 248L340 92L536 358M287 164L340 181L386 152" {...colors} strokeWidth="4" />
      </>:<>
        {[58,102,148,188].map((r,i)=><circle key={r} cx="302" cy="220" r={r} {...colors} opacity={.8-i*.14} />)}
        <path d={motif==='orbit'?'M108 310L302 220L430 144L496 278L302 220L204 95':'M101 335L195 268L270 292L369 156L495 100'} {...colors} strokeWidth="4" />
        <circle cx="302" cy="220" r="17" fill="var(--canvas-accent)" />
      </>}
      <path d="M34 380H526" stroke="var(--canvas-accent)" strokeWidth="2" opacity=".65" />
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
      <defs><marker id={marker} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10Z" fill="var(--canvas-accent)"/></marker></defs>
      {(layout.radial||[]).map(edge=>{const [x1,y1,x2,y2]=edgePoints(edge);return <line key={edge.to} {...{x1,y1,x2,y2}} stroke="var(--canvas-accent)" strokeWidth="1.5"/>;})}
      {edges.map(({edge,i,points:[x1,y1,x2,y2]})=><g key={i} data-relation-id={i} data-relation-from={edge.from} data-relation-to={edge.to} data-relation-kind={edge.kind}><line {...{x1,y1,x2,y2}} stroke="var(--canvas-accent)" strokeWidth="2" markerEnd={`url(#${marker})`}/></g>)}
    </svg>
    {edges.map(({edge,i,points:[x1,y1,x2,y2]})=>edge.label&&<span key={i} className="hw-edge-label progressive-edge-label" data-relation-id={i} style={{position:'absolute',left:(x1+x2)/2,top:(y1+y2)/2}}>{edge.label}</span>)}
  </>;
}

export function makeProgressiveHuaweiContent(page) {
  return function ProgressiveHuaweiContent({title,lead,closing,cards,layout,palette,archetype,visualPlacement,motif,images,imageCount}){
    const vm=useSlideViewModel(),colors=palettes[palette]||palettes.light,nodes=layout.nodes.filter(n=>!n.id.startsWith('meta:'));
    const hasVisual=layout.visual?.w>0;
    const vars=Object.fromEntries(paletteKeys.map((key,i)=>[(i<3?'--canvas-':i<5?'--':i===6?'--':'--canvas-')+key,colors[i]]));
    const img=images?.[0],src=typeof img==='string'?img:img?.src;
    const header=(id,fallback)=>at(layout.nodes.find(n=>n.id==='meta:'+id)||fallback);
    return <section className="slide hw-content-slide" data-layout={page.layout} data-vm-slide-id={vm.id} data-vm-slide-key={vm.key} data-vm-layout={page.key} data-vm-index={vm.index} data-theme-pack="theme17" data-label={title} data-content-plan="progressive-v1" data-plan-mode={page.track} data-archetype={archetype} style={{background:colors[0]}}>
      <div data-prop-controls={JSON.stringify(hasVisual?page.controls:[])} data-prop-defaults={JSON.stringify(page.defaultProps)} style={{position:'absolute',left:0,top:0,width:1920,height:1080,transform:'scale(var(--deck-scale))',transformOrigin:'top left'}}>
        <div className="hw-content progressive-canvas" data-hero={page.track==='visual'} data-archetype={archetype} style={{...vars,transform:'scale(1.5)',transformOrigin:'top left'}}>
          <style>{style}</style>
          {hasVisual&&<figure className="progressive-art" data-placement={visualPlacement} style={at(layout.visual)}>
            <div data-progressive-default hidden={imageCount>0&&!!src}><ConceptualArt motif={motif} placement={visualPlacement}/></div>
            <div data-progressive-slot data-dashi-host-image-slot="true" data-dashi-image-index="0" hidden={imageCount<1}>
              {imageCount>0&&src&&<img src={src} alt="" data-dashi-crop={img?.crop?JSON.stringify(img.crop):undefined}/>}
              <button type="button" data-progressive-clear data-editable-skip="true" data-export-exclude="true" aria-label="取消图片">×</button>
            </div>
            {visualPlacement==='full'&&<div aria-hidden="true" className="progressive-scrim"/>}
          </figure>}
          <h1 data-content-field="title" style={header('title',{x:64,y:40,w:1152,h:68})}>{title}</h1>
          {lead&&<p className="progressive-lead" data-content-field="conclusion" style={header('conclusion',{x:64,y:112,w:1152,h:65})}>{lead}</p>}
          <Relations layout={layout} marker={`progressive-arrow-${vm.id}`}/>
          {nodes.map((node,i)=>{const card=cards[i];return <article className="progressive-card" key={node.id} data-content-block={node.id} data-block-type={node.type} data-focus={node.focus} style={at(node)}>
            {card.label&&<h2 data-content-field="label">{card.label}</h2>}
            {card.metric&&<p className="progressive-metric"><span data-content-field="metricValue">{card.value}</span>{card.unit&&<> <span data-content-field="metricUnit">{card.unit}</span></>}</p>}
            {card.text&&<p data-content-field="text">{card.text}</p>}
            {card.delta&&<p data-content-field="metricDelta">{card.delta}</p>}
            {card.detail&&<p data-content-field="metricDetail">{card.detail}</p>}
            {card.hasBaseline&&<p><span aria-label="基线">↳ </span><span data-content-field="metricBaseline">{card.baseline}</span></p>}
            {card.evidence&&<p data-content-field="evidence">{card.evidence}</p>}
          </article>;})}
          {closing&&<p className="progressive-source" data-content-field="evidence" style={header('evidence',{x:64,y:644,w:960,h:54})}>{closing}</p>}
          {palette==='dark'&&<div className="progressive-brand" aria-hidden="true"/>}
          <img className="hw-brand" src="assets/huawei-logo.png" alt="HUAWEI" style={{...at({x:1070.05,y:663.46,w:133.37,h:29.29}),objectFit:'contain'}}/>
        </div>
      </div>
    </section>;
  };
}
