import type { PhotoEvent } from "./publicationPhoto";
export interface PublishedSocialPost {
  id: string;
  username: string;
  comment: string;
  publishedAt: string;
  platform: "x" | "reddit" | "instagram";
  tag: string;
  authorKind?: "manager" | "fan" | "stats" | "person";
  parentId?: string;
  rootId?: string;
  authorTeamId?: string;
  teamIds?: readonly string[];
  photo?: PhotoEvent;
  graphic?: { title: string; detail: string };
  match?: { winner?: string; stage?: string; close?: boolean; featuredTeam?: string };
  supporterMood?: { teamId: string; approval: number; trend: number; priority?: string };
  evidence?: {
    playerId?: string;
    feeCr?: number;
    tradeStatus?: "confirmed" | "reported";
    absenceThrough?: string;
    absenceSeason?: number;
  };
  respondsToManager?: boolean;
}

function openSocialDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("im27-social", 4);
    request.onupgradeneeded = () => {
      const db = request.result;
      const store = db.objectStoreNames.contains("posts")
        ? request.transaction!.objectStore("posts") : db.createObjectStore("posts");
      if (!store.indexNames.contains("save")) store.createIndex("save", "saveId");
      if (!store.indexNames.contains("feed")) store.createIndex("feed", ["saveId", "feedPlatform", "post.publishedAt", "post.id"]);
      if (!store.indexNames.contains("thread")) store.createIndex("thread", ["saveId", "root", "kind", "post.publishedAt"]);
      if (!store.indexNames.contains("activity")) store.createIndex("activity", ["saveId", "kind", "post.publishedAt"]);
      store.createIndex("search", "searchKeys", { multiEntry: true });
      const cursor = store.openCursor();
      cursor.onsuccess = () => {
        const row = cursor.result;
        if (!row) return;
        row.update(indexedPost(row.value.saveId, row.value.post));
        row.continue();
      };
      if (!db.objectStoreNames.contains("threads")) db.createObjectStore("threads");
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  });
}

export async function readOrCreateSocialThread(
  saveId: string,
  rootId: string,
  create: () => PublishedSocialPost[],
  reconcile: (replies: PublishedSocialPost[]) => PublishedSocialPost[],
) {
  const db = await openSocialDatabase();
  try {
    return await new Promise<PublishedSocialPost[]>((resolve, reject) => {
      const transaction = db.transaction("threads", "readwrite");
      const store = transaction.objectStore("threads");
      const key = [saveId, rootId];
      const request = store.get(key);
      let replies: PublishedSocialPost[] = [];
      let failure: unknown;
      request.onsuccess = () => {
        try {
          const saved = request.result;
          const previous = saved?.replies ?? create();
          replies = reconcile(previous);
          if (!saved || replies !== previous) store.put({ version: 1, replies }, key);
        } catch (error) {
          failure = error;
          transaction.abort();
        }
      };
      transaction.oncomplete = () => resolve(replies);
      transaction.onabort = () => reject(failure ?? transaction.error);
    });
  } finally {
    db.close();
  }
}

function enrichSocialPost(existing: PublishedSocialPost, candidate: PublishedSocialPost) {
  const teamIds = existing.teamIds?.length ? existing.teamIds : candidate.teamIds;
  const match = existing.match ?? candidate.match;
  const authorTeamId = existing.authorTeamId ?? candidate.authorTeamId;
  const photo = existing.photo ?? candidate.photo;
  const evidence = existing.evidence ?? candidate.evidence;
  if (photo === existing.photo && teamIds === existing.teamIds && match === existing.match && authorTeamId === existing.authorTeamId && evidence === existing.evidence) return existing;
  return { ...existing, photo, teamIds, match, authorTeamId, evidence };
}

function indexedPost(saveId: string, post: PublishedSocialPost) {
  const root = post.rootId ?? post.parentId;
  const kind = isManagerSocialEntry(post) ? "manager" : post.respondsToManager ? "response" : "other";
  const searchKeys: string[][] = [];
  if (!post.parentId) {
    new Set(post.teamIds).forEach(team => searchKeys.push([saveId, "team", team]));
    if (post.evidence?.playerId) searchKeys.push([saveId, "player", post.evidence.playerId]);
    const text = [post.username, post.comment, post.graphic?.title, post.graphic?.detail].join(" ");
    new Set(text.toLowerCase().match(/[a-z0-9]+/g)).forEach(word => searchKeys.push([saveId, "word", word]));
  }
  return { saveId, post, feedPlatform: post.parentId ? undefined : post.platform, root, kind, searchKeys };
}

function requestValue<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function readPosts<T>(read: (store: IDBObjectStore) => Promise<T>) {
  const db = await openSocialDatabase();
  try { return await read(db.transaction("posts").objectStore("posts")); } finally { db.close(); }
}
export async function publishSocialPosts(saveId: string, candidates: PublishedSocialPost[]): Promise<PublishedSocialPost[]> {
  if (!candidates.length) return [];
  const db = await openSocialDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction("posts", "readwrite");
      const store = tx.objectStore("posts");
      const posts: PublishedSocialPost[] = [];
      for (const candidate of Array.from(new Map(candidates.map(post => [post.id, post])).values())) {
        const request = store.get([saveId, candidate.id]);
        request.onsuccess = () => {
          const existing = request.result?.post;
          const post = existing ? enrichSocialPost(existing, candidate) : candidate;
          if (post !== existing) store.put(indexedPost(saveId, post), [saveId, post.id]);
          posts.push(post);
        };
      }
      tx.oncomplete = () => resolve(posts);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

export type FeedCursor = [string, string, string, string];
export function readSocialFeedPage(saveId: string, platform: PublishedSocialPost["platform"], day: string, before?: FeedCursor) {
  return readPosts(store => new Promise<{ posts: PublishedSocialPost[]; next?: FeedCursor }>((resolve, reject) => {
    const range = IDBKeyRange.bound([saveId, platform], before ?? [saveId, platform, day.slice(0, 10) + "\uffff", []], false, !!before);
    const request = store.index("feed").openCursor(range, "prev");
    const posts: PublishedSocialPost[] = [];
    let next: FeedCursor | undefined;
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor || posts.length === 48) { resolve({posts, next: cursor ? next : undefined}); return; }
      posts.push(cursor.value.post);
      next = cursor.key as FeedCursor;
      cursor.continue();
    };
  }));
}
export function readSocialIds(saveId: string, ids: string[]) {
  return readPosts(async store => (await Promise.all(Array.from(new Set(ids)).map(id => requestValue(store.get([saveId,id])))))
    .flatMap(row => row ? [row.post as PublishedSocialPost] : []));
}
export function readSocialActivity(saveId: string, kind: "response" | "manager", day: string) {
  return readPosts(async store => (await requestValue(store.index("activity").getAll(IDBKeyRange.bound([saveId,kind],[saveId,kind,day.slice(0,10)+"\uffff"]))))
    .map(row => row.post as PublishedSocialPost));
}
export function readResponseIds(saveId: string, day: string) {
  return readPosts(async store => (await requestValue(store.index("activity").getAllKeys(IDBKeyRange.bound([saveId,"response"],[saveId,"response",day.slice(0,10)+"\uffff"]))))
    .map(key => String((key as IDBValidKey[])[1])));
}
export function readThreadReplies(saveId: string, rootId: string) {
  return readPosts(async store => (await requestValue(store.index("thread").getAll(IDBKeyRange.bound([saveId,rootId],[saveId,rootId,[]]))))
    .map(row => row.post as PublishedSocialPost));
}
export function readEngagementCounts(saveId: string, ids: string[], day: string) {
  return readPosts(async store => Object.fromEntries(await Promise.all(ids.map(async id => {
    const counts = await Promise.all(["other","manager","response"].map(kind => requestValue(store.index("thread").count(
      IDBKeyRange.bound([saveId,id,kind],[saveId,id,kind,day.slice(0,10)+"\uffff"])))));
    return [id, counts];
  }))));
}
export function searchSocialRoots(saveId: string, target: { kind: "team" | "player" | "match"; id: string; label: string }, matches: (post: PublishedSocialPost) => boolean) {
  return readPosts(async store => {
    const index = store.index("search");
    const requests: IDBRequest<any[]>[] = [];
    if (target.kind === "match") {
      const prefix = `match:${target.id}:`;
      requests.push(store.getAll(IDBKeyRange.bound([saveId, prefix], [saveId, prefix + "\uffff"])));
    } else {
      requests.push(index.getAll([saveId, target.kind, target.id]));
      if (target.kind === "player") {
        const words = target.label.toLowerCase().match(/[a-z0-9]+/g) ?? [];
        const longest = words.sort((a, b) => b.length - a.length)[0];
        if (longest) requests.push(index.getAll([saveId, "word", longest]));
      }
    }
    const results = new Map<string, PublishedSocialPost>();
    for (const rows of await Promise.all(requests.map(requestValue))) {
      for (const { post } of rows) if (!post.parentId && matches(post)) results.set(post.id, post);
    }
    return Array.from(results.values());
  });
}

export function isManagerSocialEntry(post: PublishedSocialPost) {
  return post.authorKind === "manager" || (!post.authorKind && post.username.endsWith(" Manager"));
}

export async function publishSocialReply(saveId: string, post: PublishedSocialPost, responses: readonly PublishedSocialPost[] = []): Promise<void> {
  const db = await openSocialDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("posts", "readwrite");
      const store = transaction.objectStore("posts");
      store.add(indexedPost(saveId, post), [saveId, post.id]);
      for (const response of responses) store.add(indexedPost(saveId, response), [saveId, response.id]);
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}
