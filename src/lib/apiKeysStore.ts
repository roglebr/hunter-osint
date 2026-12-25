/**
 * Legacy cleanup: provider keys used to be kept in each user's browser.
 * They are now admin-managed on the server, so any old local copy is removed.
 */
export function clearLegacyUserApiKeys(): void {
  if (typeof window === 'undefined') return;
  try {
    for (let i = window.localStorage.length - 1; i >= 0; i--) {
      const key = window.localStorage.key(i);
      if (key?.startsWith('hunter_api_keys_v1_')) {
        window.localStorage.removeItem(key);
      }
    }
  } catch {
    // Storage unavailable; server-side keys are unaffected.
  }
}
