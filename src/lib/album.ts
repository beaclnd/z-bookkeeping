import { api } from '../api';
import type { AlbumItem } from '../types';
import { today } from './format';
import { cacheAlbum } from './offline';

/** 一轮最多请求几次：服务端每次补录 2 期，40 次足够覆盖 6 年以上的往期 */
const MAX_ROUNDS = 40;
let inflight: Promise<AlbumItem[]> | null = null;

/**
 * 同步画报册：服务端每次请求顺带自动补录最多 2 期往月画报（老用户的历史月份），
 * 还有待补录时继续请求，直到补完或某一轮没有新增（防止空转）。
 * 每轮结果都会写入本地缓存并回调 onProgress；同一时间只跑一轮，重复调用共用同一个结果
 */
export function syncAlbum(uid: number, onProgress?: (items: AlbumItem[], pending: number) => void): Promise<AlbumItem[]> {
  if (inflight) {
    void inflight.then((items) => onProgress?.(items, 0));
    return inflight;
  }
  inflight = (async () => {
    let items: AlbumItem[] = [];
    for (let round = 0; round < MAX_ROUNDS; round++) {
      const res = await api<{ items: AlbumItem[]; pending?: number }>(`/wrapped/album?today=${today()}`);
      const grew = res.items.length > items.length;
      items = res.items;
      cacheAlbum(uid, items);
      const pending = res.pending ?? 0;
      onProgress?.(items, grew ? pending : 0);
      if (!pending || !grew) break;
    }
    return items;
  })().finally(() => {
    inflight = null;
  });
  return inflight;
}
