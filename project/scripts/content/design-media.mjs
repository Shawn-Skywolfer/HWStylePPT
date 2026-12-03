import fs from 'node:fs';
import path from 'node:path';
import {digest} from './model.mjs';
import {generateImage, imageProviderConfig} from '../preview/image-provider.mjs';

export function designImagePrompt(slide, deckDesign) {
  const elements = [slide.designSpec?.visualElements].flat().filter(value=>value?.trim());
  if (!elements.length) return null;
  const tone = deckDesign?.tone || '';
  const composition = slide.designSpec.composition || '';
  const prompt = [elements.join('\n'),tone && '视觉调性：'+tone,composition && '构图：'+composition].filter(Boolean).join('\n');
  return {elements,tone,composition,prompt};
}

export async function applyAuthorizedDesignImages(owner, outputDir, document, compiled, {
  signal, provider = imageProviderConfig, generate = generateImage, attempts = new Map(),
} = {}) {
  if (document.designSpec?.autoImageGeneration !== true) return;
  const prompts = compiled.goal.preview?.mediaPrompts || {};
  const targets = compiled.goal.slides.filter(slide=>prompts[slide.id] && slide.props.imageCount > 0 && !slide.props.images?.[0]);
  if (!targets.length) return;
  const warn = (slideId, code, message) => compiled.warnings.push({slideId,code,message});
  const configuration = provider(owner);
  if (!configuration?.available) {
    for (const slide of targets) warn(slide.id,'DESIGN_IMAGE_PROVIDER_UNAVAILABLE','本机没有可用的生图配置，已保留提示词与默认视觉。');
    return;
  }
  const extensions = {'image/png':'png','image/jpeg':'jpg','image/webp':'webp'};
  for (const slide of targets) {
    signal?.throwIfAborted();
    const prompt = prompts[slide.id].prompt, frame = slide.props.layout?.visual;
    const ratio = frame?.w > 0 && frame?.h > 0 ? frame.w/frame.h : 1;
    const key = digest([slide.id,prompt]), base = 'assets/user-media/storyboard-'+key;
    const cached = Object.values(extensions).map(extension=>base+'.'+extension).find(relative=>fs.existsSync(path.join(outputDir,relative)));
    if (cached) {
      slide.props.images = [cached,...(slide.props.images||[]).slice(1)];
      continue;
    }
    try {
      if (attempts.has(key)) throw attempts.get(key);
      const request = AbortSignal.timeout(10*60*1000);
      const image = await generate({...configuration,enabled:true},{prompt,ratio,consent:true},{signal:signal?AbortSignal.any([signal,request]):request});
      if (!extensions[image.mime] || !image.bytes?.length) throw new Error('Unsupported image result');
      const relative = base+'.'+extensions[image.mime], file = path.join(outputDir,relative);
      fs.mkdirSync(path.dirname(file),{recursive:true});
      fs.writeFileSync(file,image.bytes);
      slide.props.images = [relative,...(slide.props.images||[]).slice(1)];
    } catch (error) {
      signal?.throwIfAborted();
      attempts.set(key,error);
      warn(slide.id,'DESIGN_IMAGE_GENERATION_FAILED','图片生成未完成，已保留提示词与默认视觉。');
    }
  }
}
