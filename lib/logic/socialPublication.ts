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
    const request = indexedDB.open("im27-social", 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("posts")) db.createObjectStore("posts").createIndex("save", "saveId");
      if (!db.objectStoreNames.contains("threads")) db.createObjectStore("threads");
    };
    request.onsuccess = () => resolve(request.result);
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
  const evidence = existing.evidence ?? candidate.evidence;
  if (teamIds === existing.teamIds && match === existing.match && authorTeamId === existing.authorTeamId && evidence === existing.evidence) return existing;
  return { ...existing, teamIds, match, authorTeamId, evidence };
}

export async function publishSocialPosts(saveId: string, candidates: PublishedSocialPost[], readHistory = true): Promise<PublishedSocialPost[]> {
  const db = await openSocialDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction("posts", "readwrite");
      const store = transaction.objectStore("posts");
      let posts: PublishedSocialPost[] = [];
      const unique = Array.from(new Map(candidates.map(post => [post.id, post])).values());
      function publish(candidate: PublishedSocialPost, existing?: PublishedSocialPost) {
        const post = existing ? enrichSocialPost(existing, candidate) : candidate;
        if (post !== existing) store.put({ saveId, post }, [saveId, post.id]);
        return post;
      }
      if (readHistory) {
        const request = store.index("save").getAll(saveId);
        request.onsuccess = () => {
          const history = new Map<string, PublishedSocialPost>(request.result.map((row: { post: PublishedSocialPost }) => [row.post.id, row.post]));
          for (const candidate of unique) history.set(candidate.id, publish(candidate, history.get(candidate.id)));
          posts = Array.from(history.values());
        };
      } else {
        for (const candidate of unique) {
          const request = store.get([saveId, candidate.id]);
          request.onsuccess = () => posts.push(publish(candidate, request.result?.post));
        }
      }
      transaction.oncomplete = () => resolve(posts);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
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
      store.add({ saveId, post }, [saveId, post.id]);
      for (const response of responses) store.add({ saveId, post: response }, [saveId, response.id]);
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}
