// Simple reactive favorites manager using per-user localStorage and CustomEvent
const STORAGE_PREFIX = "milky_favorites_user_";
const LEGACY_STORAGE_KEY = "milky_favorites";
const EVENT_NAME = "milky_favorites_updated";

function getStorageKey(userId?: number | null): string | null {
  if (!userId) return null;
  return `${STORAGE_PREFIX}${userId}`;
}

export function getFavoriteIds(userId?: number | null): number[] {
  if (typeof window === "undefined") return [];
  const key = getStorageKey(userId);
  if (!key) return [];
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function isFavorite(id: number, userId?: number | null): boolean {
  const ids = getFavoriteIds(userId);
  return ids.includes(id);
}

export function toggleFavorite(id: number, userId?: number | null): boolean {
  if (typeof window === "undefined") return false;
  const key = getStorageKey(userId);
  if (!key) return false;

  const ids = getFavoriteIds(userId);
  const exists = ids.includes(id);
  const nextIds = exists ? ids.filter((item) => item !== id) : [...ids, id];

  try {
    localStorage.setItem(key, JSON.stringify(nextIds));
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    window.dispatchEvent(
      new CustomEvent(EVENT_NAME, { detail: { userId, ids: nextIds } })
    );
  } catch (e) {
    console.error("Lỗi khi lưu yêu thích:", e);
  }

  return !exists;
}

export function subscribeFavorites(
  callback: (ids: number[]) => void,
  getUserId?: () => number | null | undefined
): () => void {
  if (typeof window === "undefined") return () => {};

  const handler = (e: Event) => {
    const currentUserId = getUserId ? getUserId() : null;
    if (!currentUserId) {
      callback([]);
      return;
    }
    const customEvent = e as CustomEvent<{ userId?: number; ids?: number[] }>;
    if (
      customEvent.detail &&
      customEvent.detail.userId === currentUserId &&
      Array.isArray(customEvent.detail.ids)
    ) {
      callback(customEvent.detail.ids);
    } else {
      callback(getFavoriteIds(currentUserId));
    }
  };

  window.addEventListener(EVENT_NAME, handler);
  window.addEventListener("storage", handler);

  return () => {
    window.removeEventListener(EVENT_NAME, handler);
    window.removeEventListener("storage", handler);
  };
}
