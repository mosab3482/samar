import { useEffect, useState } from "react";
import { usePrefs } from "../../stores/prefs";

/** The background of a chat: its own, or the one all chats share. */
export const useWallpaper = (conversationId?: string) =>
  usePrefs(({ wallpaper, chatWallpapers }) => (conversationId && chatWallpapers[conversationId]) || wallpaper);

const PHOTO = "photo:";
export const isPhoto = (id: string) => id.startsWith(PHOTO);

/* Your own pictures live in this browser only. They are too large for the preferences, and nobody else needs them. */
const database = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("samar", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("backgrounds");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

async function inStore<Result>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<Result>): Promise<Result> {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const request = action(db.transaction("backgrounds", mode).objectStore("backgrounds"));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

/** Uses a background for one chat, or for all of them. `null` gives a chat the shared one back. */
export async function setWallpaper(choice: string | Blob | null, conversationId?: string) {
  let id = choice as string | null;
  if (choice instanceof Blob) {
    id = PHOTO + crypto.randomUUID();
    await inStore("readwrite", (store) => store.put(choice, id!));
  }
  const { set, chatWallpapers } = usePrefs.getState();
  if (conversationId) {
    const rest = { ...chatWallpapers };
    delete rest[conversationId];
    set({ chatWallpapers: id ? { ...rest, [conversationId]: id } : rest });
  } else if (id) set({ wallpaper: id });
  await dropUnusedPhotos();
}

async function dropUnusedPhotos() {
  const { wallpaper, chatWallpapers } = usePrefs.getState();
  const used = new Set([wallpaper, ...Object.values(chatWallpapers)]);
  for (const key of await inStore("readonly", (store) => store.getAllKeys())) {
    if (!used.has(String(key))) await inStore("readwrite", (store) => store.delete(key));
  }
}

/** Someone else may sign in here next. Colours stay, pictures and what belongs to a chat go. */
export function forgetChatBackgrounds() {
  const { wallpaper, set } = usePrefs.getState();
  set({ chatWallpapers: {}, ...(isPhoto(wallpaper) && { wallpaper: "plain" }) });
  // Private windows of some browsers have no storage, and then there is nothing to remove.
  dropUnusedPhotos().catch(() => {});
}

/** An address for a stored picture, for as long as it is on screen. */
export function usePhotoUrl(id: string): string | null {
  const [shown, setShown] = useState<{ id: string; url: string } | null>(null);
  useEffect(() => {
    let url = "";
    let gone = false;
    inStore<Blob | undefined>("readonly", (store) => store.get(id)).then(
      (blob) => {
        if (!blob || gone) return;
        url = URL.createObjectURL(blob);
        setShown({ id, url });
      },
      () => {},
    );
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id]);
  return shown?.id === id ? shown.url : null;
}
