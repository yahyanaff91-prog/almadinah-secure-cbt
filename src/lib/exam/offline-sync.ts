import type { AnswerPayload } from "./types";

export interface QueuedAnswer {
  question_id: string;
  answer_payload: AnswerPayload;
  is_flagged_doubt: boolean;
  client_updated_at: number;
}

const STORAGE_PREFIX = "almadinah_cbt_offline_queue_";

function getStorageKey(sessionId: string): string {
  return `${STORAGE_PREFIX}${sessionId}`;
}

/**
 * Resilient local buffer for exam answers when internet drops or browser reloads.
 * Safe in SSR/test environments via optional Storage injection.
 */
export function loadOfflineQueue(
  sessionId: string,
  storage?: Pick<Storage, "getItem">
): Record<string, QueuedAnswer> {
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (!store) return {};
  try {
    const raw = store.getItem(getStorageKey(sessionId));
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, QueuedAnswer>;
  } catch {
    return {};
  }
}

export function enqueueOfflineAnswer(
  sessionId: string,
  item: QueuedAnswer,
  storage?: Pick<Storage, "getItem" | "setItem">
): Record<string, QueuedAnswer> {
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  const current = loadOfflineQueue(sessionId, store);
  const existing = current[item.question_id];

  // Keep latest timestamped answer
  if (!existing || item.client_updated_at >= existing.client_updated_at) {
    current[item.question_id] = item;
  }

  if (store) {
    try {
      store.setItem(getStorageKey(sessionId), JSON.stringify(current));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }
  return current;
}

export function clearSyncedAnswers(
  sessionId: string,
  syncedQuestionIds: { question_id: string; client_updated_at: number }[],
  storage?: Pick<Storage, "getItem" | "setItem" | "removeItem">
): Record<string, QueuedAnswer> {
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  const current = loadOfflineQueue(sessionId, store);

  for (const synced of syncedQuestionIds) {
    const entry = current[synced.question_id];
    if (entry && entry.client_updated_at <= synced.client_updated_at) {
      delete current[synced.question_id];
    }
  }

  if (store) {
    try {
      if (Object.keys(current).length === 0) {
        store.removeItem(getStorageKey(sessionId));
      } else {
        store.setItem(getStorageKey(sessionId), JSON.stringify(current));
      }
    } catch {
      // Ignore storage errors
    }
  }

  return current;
}
