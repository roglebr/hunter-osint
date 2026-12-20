import { UserApiKeys } from './types';

function getKeyStorageKey(userId: string): string {
  return `hunter_api_keys_v1_${userId}`;
}

export function loadUserApiKeys(userId: string): UserApiKeys {
  if (typeof window === 'undefined' || !userId) return {};
  try {
    const raw = window.localStorage.getItem(getKeyStorageKey(userId));
    if (!raw) return {};
    return JSON.parse(raw) as UserApiKeys;
  } catch {
    return {};
  }
}

export function saveUserApiKeys(userId: string, keys: UserApiKeys): void {
  if (typeof window === 'undefined' || !userId) return;
  window.localStorage.setItem(getKeyStorageKey(userId), JSON.stringify(keys));
}
