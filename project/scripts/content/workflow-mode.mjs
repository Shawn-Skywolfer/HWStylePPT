import {WorkbenchError} from './model.mjs';
export const MODE_CHOICES=[{id:'fine',label:'精细模式（脑图）'},{id:'direct',label:'标准直出'},{id:'storyboard',label:'分镜模式（按设计指令生成）'}];
export const MODE_QUESTION='本次采用哪种模式？可先在脑图梳理内容、按标准版式直接生成，或按逐页设计指令生成。';
export function workflowMode(value){const modes={fine:'fine',mindmap:'fine',yes:'fine',true:'fine','精细':'fine','脑图':'fine','是':'fine',direct:'direct',fast:'direct',no:'direct',false:'direct','直出':'direct','否':'direct',storyboard:'storyboard','分镜':'storyboard','分镜模式':'storyboard'};const key=String(value??'').trim().toLowerCase();return Object.hasOwn(modes,key)?modes[key]:'';}
export function requireWorkflowMode(value){const mode=workflowMode(value);if(!mode)throw new WorkbenchError(MODE_QUESTION,409,'WORKFLOW_MODE_REQUIRED');return mode;}

export function requireEntryMode(entry, requested, recorded) {
  const saved = workflowMode(recorded);
  const mode = requireWorkflowMode(requested || saved);
  if ((saved && saved !== mode) || (entry === 'direct' && mode === 'fine') || (entry === 'create' && mode === 'direct')) {
    throw new WorkbenchError('入口与已确认模式不符。精细模式须经脑图审稿，直出模式使用 direct，分镜模式可直接生成或经脑图审稿。切换前请先确认并更新需求记录。',409,'WORKFLOW_MODE_MISMATCH');
  }
  return mode;
}

export function diagnoseInputMode(input) {
  const text = String(input ?? '');
  const outline = text.split(/\r?\n/).filter(line=>/^\s*(?:#{1,4}\s|(?:第\s*)?(?:\d+|[一二三四五六七八九十]+)[页章节.、):：]|(?:slide|page|p)\s*\d+\b)/i.test(line));
  const contentMaturity = outline.length >= 2 || (/结论|论点|objective|conclusion/i.test(text) && /证据|行动|数据|evidence|recommendation/i.test(text)) ? 'structured' : 'rough';
  const designSignals = Object.entries({
    composition:/构图|布局|分区|通栏|左.{0,12}(?:图|文).{0,18}右|中心.{0,12}(?:气泡|概念)|composition|full.bleed|split.screen/i,
    imagery:/插画|配图|视觉元素|生图提示|概念图|隐喻|海报|illustration|image prompt|visual metaphor/i,
    style:/设计指令|视觉调性|风格|沉浸|配色|色板|palette|visual style|dark.immersive/i,
  }).filter(([,pattern])=>pattern.test(text)).map(([key])=>key);
  const designSpecificity = designSignals.includes('composition') || designSignals.length >= 2 ? 'detailed' : designSignals.length ? 'general' : 'low';
  const mode = designSpecificity === 'detailed' ? 'storyboard' : contentMaturity === 'structured' ? 'direct' : 'fine';
  const rationale = {fine:'当前素材适合先整理主题与逐页论点。',direct:'输入已有清晰结构，适合使用标准版式直出。',storyboard:'输入包含具体设计要求，适合保留逐页设计指令。'}[mode];
  const question = {fine:'是否先在脑图梳理和确认内容？',direct:'是否按现有结构使用标准版式直出？',storyboard:'是否按分镜指令直接生成，还是先在脑图审核正文？'}[mode];
  return {mode,contentMaturity,designSpecificity,rationale,signals:{outlineCount:outline.length,design:designSignals},question};
}
