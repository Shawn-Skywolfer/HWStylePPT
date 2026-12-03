export const DESIGN_TRACKS = ['template', 'canvas', 'visual'];
export const CANVAS_ARCHETYPES = {
  'left-visual-right-steps-bottom-metrics': /左.{0,8}(?:大图|概念区).{0,20}右.{0,12}(?:步骤|三步)|left.visual.*right.steps/i,
  'hub-spoke-radial': /中心.{0,16}(?:四周|发散|辐射)|hub.spoke|radial/i,
  'dark-immersive-split': /沉浸.*(?:对比|分屏|冲击)|dark.immersive/i,
  'hero-kpi-asymmetric': /(?:巨型|超大|大数字).*(?:非对称|分区)|hero.kpi/i,
  'declarative-grid': /自由画布|自定义分区|声明式网格|declarative.grid/i,
};

const record = value => value && typeof value === 'object' && !Array.isArray(value);
const pick = (value, allowed, fallback = '') => allowed.includes(value) ? value : fallback;
const strings = value => Array.isArray(value) ? value.filter(item => typeof item === 'string') : [];
const copyStrings = (output, value, keys) => {
  for (const key of keys) if (typeof value[key] === 'string') output[key] = value[key];
};

export function normalizeDeckDesign(value) {
  if (!record(value)) return undefined;
  const result = {
    paletteMode: pick(value.paletteMode, ['strict-huawei', 'accent-allowed', 'dark-impact'], 'strict-huawei'),
    allowTracks: Array.isArray(value.allowTracks) ? DESIGN_TRACKS.filter(track => value.allowTracks.includes(track)) : [...DESIGN_TRACKS],
    autoImageGeneration: value.autoImageGeneration === true,
  };
  if (pick(value.density, ['minimal', 'balanced', 'detailed'])) result.density = value.density;
  copyStrings(result, value, ['tone', 'rawDirectives']);
  return result;
}

export function normalizeSlideDesign(value) {
  if (!record(value)) return undefined;
  const result = {};
  if ('preferredTrack' in value) result.preferredTrack = pick(value.preferredTrack, DESIGN_TRACKS);
  if ('paletteOverride' in value) result.paletteOverride = pick(value.paletteOverride, ['light', 'dark', 'accent']);
  copyStrings(result, value, ['composition', 'rawDirectives', 'visualElements']);
  if (Array.isArray(value.visualElements)) result.visualElements = strings(value.visualElements);
  if (Array.isArray(value.iconHints)) result.iconHints = strings(value.iconHints);
  if (typeof value.emphasis === 'string' || Array.isArray(value.emphasis) || record(value.emphasis)) result.emphasis = structuredClone(value.emphasis);
  if (Array.isArray(value.canvasZones) || record(value.canvasZones)) result.canvasZones = structuredClone(value.canvasZones);
  return result;
}

export function remapDesignBlockIds(value, ids) {
  const remap = part => {
    if (typeof part === 'string') return ids.get(part) || part;
    if (Array.isArray(part)) return part.map(remap);
    if (record(part)) return Object.fromEntries(Object.entries(part).map(([key, item]) => [key, remap(item)]));
    return part;
  };
  for (const key of ['emphasis', 'canvasZones']) if (value[key] !== undefined) value[key] = remap(value[key]);
}
