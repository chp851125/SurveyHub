/** 所有 localStorage key 的前綴（P4：清空紀錄即刪除此前綴的所有 key）。 */
export const STORAGE_PREFIX = 'surveyhub:';

/** 種子與基準日（第一次寫入時才建立） */
export const META_KEY = `${STORAGE_PREFIX}meta`;

/** 資料集合（疊加層）的 key，例如 surveyhub:surveys */
export const collectionKey = (name: string): string => `${STORAGE_PREFIX}${name}`;

/** 目前身分（只存在 sessionStorage，P5） */
export const SESSION_USER_KEY = `${STORAGE_PREFIX}currentUser`;
