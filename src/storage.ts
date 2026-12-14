type StorageKind = "localStorage" | "sessionStorage";

function storage(kind: StorageKind): Storage | null {
  try {
    return window[kind];
  } catch (error) {
    if (error instanceof DOMException) return null;
    throw error;
  }
}

export function readItem(kind: StorageKind, key: string): string | null {
  return storage(kind)?.getItem(key) ?? null;
}

export function writeItem(kind: StorageKind, key: string, value: string | null) {
  const store = storage(kind);
  if (!store) return;
  try {
    if (value === null) store.removeItem(key);
    else store.setItem(key, value);
  } catch (error) {
    if (!(error instanceof DOMException)) throw error;
  }
}
