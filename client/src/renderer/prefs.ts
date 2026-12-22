import { create } from 'zustand';

const STORAGE_KEY = 'battleship.settings';

export interface Prefs {
  sound: boolean;
  music: boolean;
  challenge: boolean;
  ready: boolean;
  connection: boolean;
}

function load(): Prefs {
  const defaults = { sound: true, music: true, challenge: true, ready: true, connection: true };
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') };
  } catch {
    return defaults;
  }
}

/** Lựa chọn ở màn Cài đặt, lưu trên thiết bị này */
export const usePrefs = create<Prefs>(load);

export function savePrefs(prefs: Prefs) {
  usePrefs.setState(prefs);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    /* bộ nhớ trình duyệt có thể bị chặn – vẫn giữ thiết lập trong phiên */
  }
}
