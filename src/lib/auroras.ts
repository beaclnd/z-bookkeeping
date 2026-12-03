import type { ConstellationId } from './stars';

/**
 * 极光主题：集齐一个星座解锁一套，改变总览卡（hero 卡）的配色光晕与流动极光。
 * '' 为默认「晨曦」，人人可用。配色见 styles.css 的 html[data-aurora]
 */
export interface AuroraSpec {
  id: '' | ConstellationId;
  name: string;
  /** 预览色：主色 → 副色 */
  a: string;
  b: string;
}

export const AURORAS: readonly AuroraSpec[] = [
  { id: '', name: '晨曦', a: '#a78bfa', b: '#f4b68a' },
  { id: 'heng', name: '鎏金', a: '#f5a32c', b: '#ffd48a' },
  { id: 'zhi', name: '青岚', a: '#14b8a6', b: '#7dd3fc' },
  { id: 'cha', name: '星紫', a: '#8b6cff', b: '#c4b5fd' },
  { id: 'tong', name: '霞光', a: '#ff8a5c', b: '#f9a8d4' },
  { id: 'yan', name: '烟火', a: '#e8608f', b: '#fbbf24' },
];

export const AURORA_MAP: ReadonlyMap<string, AuroraSpec> = new Map(AURORAS.map((a) => [a.id, a]));
