'use client';

// lib/realtime/useNotifications.ts
//
// Realtime subscription for the signed-in user's in-app notifications. Mirrors
// the connection-status + auto-reconnect pattern of `useTradeRealtime` and
// `useConversationRealtime`: it seeds from a server-provided initial list,
// subscribes to Postgres Changes on `cardtrade.notifications` filtered by
// `user_id=eq.<meId>`, merges rows into local state, and exposes a
// {@link ConnectionStatus} for a live / reconnecting indicator plus a derived
// unread count.
//
// BOTH INSERT AND UPDATE are subscribed, and the UPDATE half is load-bearing:
// this hook is mounted twice per page (the header bell and, on /notifications,
// the centre), those instances hold separate state, and read-state is changed by
// whichever one the member clicked. UPDATE is the only channel through which the
// other instance learns. See `applyUpdate`.

import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import type {
  RealtimeChannel,
  RealtimePostgresChangesPayload,
} from '@supabase/supabase-js';
import { listMyNotifications } from '@/lib/actions/notifications';
import { parseContractLink, type ContractMove } from '@/lib/notifications/linkedContract';
import { uniqueRealtimeTopic } from '@/lib/realtime/channelTopic';
import { createClient } from '@/lib/supabase/browser';
import type { Tables } from '@/lib/supabase/database.types';
import { DB_SCHEMA } from '@/lib/supabase/schema';

/**
 * A notification row, strongly typed from the generated database types, plus the
 * read-time `target_missing` flag `listMyNotifications` adds. Rows arriving over
 * Realtime are new, so their target exists and the flag is simply absent. The server
 * list also fills a contract-linked row's subject when its producer named none, and the
 * contract's live move for the reader, neither of which a table read can (`withDescription`).
 */
export type NotificationRow = Tables<'notifications'> & {
  target_missing?: boolean;
  contract_move?: ContractMove | null;
};

/**
 * Connection state of the underlying Realtime channel, surfaced so the bell UI
 * can render a live / reconnecting indicator.
 *
 * - `connecting`    — initial subscription in progress, no live link yet.
 * - `live`          — channel subscribed; new notifications arrive in real time.
 * - `reconnecting`  — the channel dropped and a resubscribe is being attempted.
 * - `error`         — reconnection attempts have been exhausted.
 */
export type ConnectionStatus = 'connecting' | 'live' | 'reconnecting' | 'error';

/** Shape returned by {@link useNotifications}. */
export interface UseNotificationsResult {
  /** The caller's notifications, newest-first. */
  notifications: NotificationRow[];
  /** Count of notifications with `read_at === null`. */
  unreadCount: number;
  /** Current Realtime connection status (drives the live indicator). */
  connectionStatus: ConnectionStatus;
  /** Optimistically mark one notification read in local state. */
  markReadLocal: (id: string) => void;
  /** Optimistically mark all notifications read in local state. */
  markAllReadLocal: () => void;
  /** Roll an optimistic read back: these rows are unread again (the save failed). */
  markUnreadLocal: (ids: readonly string[]) => void;
}

/** Base delay (ms) for the reconnect backoff. */
const RECONNECT_BASE_DELAY_MS = 1_000;
/** Ceiling (ms) for the reconnect backoff. */
const RECONNECT_MAX_DELAY_MS = 30_000;
/** Maximum number of automatic reconnect attempts before giving up. */
const MAX_RECONNECT_ATTEMPTS = 10;

/**
 * How long UPDATE events are buffered before being applied as one batch.
 *
 * A bulk read-marking emits one event per row; without a window each becomes its
 * own render, in every mounted instance of this hook.
 */
const UPDATE_COALESCE_MS = 50;

/** Compute an exponential backoff delay, capped at {@link RECONNECT_MAX_DELAY_MS}. */
function backoffDelay(attempt: number): number {
  return Math.min(RECONNECT_BASE_DELAY_MS * 2 ** attempt, RECONNECT_MAX_DELAY_MS);
}

/** Reverse-chronological comparator (newest first) by `created_at`, id tie-break. */
function byCreatedAtDesc(a: NotificationRow, b: NotificationRow): number {
  if (a.created_at === b.created_at) return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
  return a.created_at < b.created_at ? 1 : -1;
}

/**
 * Keep what the server list knew about a row that a table read cannot: whether its
 * contract still opens, the subject it took from that contract when its producer named
 * none, and what the contract is waiting on (`listMyNotifications`). The table's own
 * values win where it has them.
 */
function withDescription(row: NotificationRow, described: NotificationRow): NotificationRow {
  return {
    ...row,
    target_missing: row.target_missing ?? described.target_missing,
    contract_move: row.contract_move ?? described.contract_move,
    subject_title: row.subject_title ?? described.subject_title,
    image_path: row.image_path ?? described.image_path,
    actor_name: row.actor_name ?? described.actor_name,
  };
}

/**
 * Subscribe to the signed-in user's notifications in real time.
 *
 * Given the current user's `meId` and an `initial` server-provided list, this
 * hook:
 * 1. Seeds local state from `initial` (so the bell has content immediately).
 * 2. Subscribes to Postgres Changes for INSERT on `notifications`
 *    (`user_id=eq.meId`) so new notifications arrive without a reload.
 * 3. Exposes a {@link ConnectionStatus} derived from the channel's subscribe
 *    callback, and auto-reconnects with exponential backoff on drop. On every
 *    (re)connect it reloads a fresh snapshot to avoid missing rows that arrived
 *    while the channel was down.
 *
 * The channel is torn down on unmount (or when `meId` changes).
 */
export function useNotifications(
  meId: string | null | undefined,
  initial: NotificationRow[] = [],
): UseNotificationsResult {
  const [notifications, setNotifications] = useState<NotificationRow[]>(() =>
    [...initial].sort(byCreatedAtDesc),
  );
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>('connecting');

  // Stable browser client for the lifetime of the hook instance.
  const supabaseRef = useRef<ReturnType<typeof createClient> | null>(null);
  if (supabaseRef.current === null) {
    supabaseRef.current = createClient();
  }

  // Merge a single INSERT into local state, de-duplicated by id, newest-first.
  const applyInsert = useCallback(
    (payload: RealtimePostgresChangesPayload<NotificationRow>) => {
      const next = payload.new as NotificationRow;
      if (!next?.id) return;
      setNotifications((prev) => {
        if (prev.some((n) => n.id === next.id)) return prev;
        return [next, ...prev].sort(byCreatedAtDesc);
      });
      // A Realtime payload is the bare row. One that links to a sale or trade and names
      // no card is described by the server list, as every loaded row is
      // (`lib/notifications/linkedContract.ts`); until that answers it reads as before.
      if (!next.subject_title && parseContractLink(next.link)) {
        void listMyNotifications(10)
          .then((result) => {
            const described = result.ok
              ? result.notifications.find((row) => row.id === next.id)
              : undefined;
            if (!described) return;
            setNotifications((prev) =>
              prev.map((row) => (row.id === next.id ? withDescription(row, described) : row)),
            );
          })
          .catch(() => {
            // Decoration only: the row already shows its own title and body.
          });
      }
    },
    [],
  );

  /**
   * Merge a single UPDATE — in practice a `read_at` transition — into local state.
   *
   * WHY UPDATE IS SUBSCRIBED AND NOT JUST INSERT. The notifications page can be
   * open while another view marks rows read. These are separate React state, so
   * a local optimistic update in one instance is invisible to the other. UPDATE
   * is the channel that brings `read_at` across. The header bell does not mount
   * this hook; it refreshes from the server when its panel opens.
   *
   * Subscribing to UPDATE makes the hook's state track the TABLE rather than
   * whichever instance happened to perform the mutation, which is what it already
   * claimed to do — and it fixes the same divergence for a read performed in
   * another tab or on another device.
   *
   * Rows are merged, never appended: an UPDATE for a row this instance has not
   * loaded (older than its 50-row window) is ignored rather than being inserted
   * out of position.
   *
   * COALESCED, BECAUSE "MARK ALL READ" IS N WRITES. Postgres emits one change
   * event per ROW, so clearing thirty notifications delivered thirty separate
   * payloads. Applying each one individually meant thirty `setNotifications`
   * calls — and this hook is mounted twice per page (the header bell and the
   * notification centre), so sixty renders for one button press. That is the
   * jitter, and it scales with how long you leave the badge unread.
   *
   * Events inside {@link UPDATE_COALESCE_MS} are merged and applied once. The
   * window is short enough to read as immediate and long enough to swallow a
   * bulk write's fan-out.
   */
  const pendingUpdates = useRef<Map<string, NotificationRow>>(new Map());
  const flushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const applyUpdate = useCallback(
    (payload: RealtimePostgresChangesPayload<NotificationRow>) => {
      const next = payload.new as NotificationRow;
      if (!next?.id) return;

      pendingUpdates.current.set(next.id, next);
      if (flushTimer.current !== null) return;

      flushTimer.current = setTimeout(() => {
        flushTimer.current = null;
        const batch = pendingUpdates.current;
        pendingUpdates.current = new Map();

        setNotifications((prev) => {
          let changed = false;
          const merged = prev.map((row) => {
            const incoming = batch.get(row.id);
            if (!incoming) return row;
            // The only field that moves is `read_at`, and the local optimistic
            // update has usually already set it — with a slightly different
            // timestamp than the server's. Comparing read/unread rather than the
            // value keeps the echo of our own write from causing a render.
            if ((row.read_at === null) === (incoming.read_at === null)) return row;
            changed = true;
            return { ...row, ...incoming };
          });
          return changed ? merged : prev;
        });
      }, UPDATE_COALESCE_MS);
    },
    [],
  );

  // The buffer outlives any one channel, so it is cleared on unmount rather than
  // in the subscription effect below.
  useEffect(
    () => () => {
      if (flushTimer.current !== null) clearTimeout(flushTimer.current);
    },
    [],
  );

  const markReadLocal = useCallback((id: string) => {
    const now = new Date().toISOString();
    setNotifications((prev) =>
      prev.map((n) => (n.id === id && n.read_at === null ? { ...n, read_at: now } : n)),
    );
  }, []);

  const markAllReadLocal = useCallback(() => {
    const now = new Date().toISOString();
    setNotifications((prev) =>
      prev.map((n) => (n.read_at === null ? { ...n, read_at: now } : n)),
    );
  }, []);

  const markUnreadLocal = useCallback((ids: readonly string[]) => {
    if (ids.length === 0) return;
    const rollback = new Set(ids);
    setNotifications((prev) =>
      prev.map((n) => (rollback.has(n.id) ? { ...n, read_at: null } : n)),
    );
  }, []);

  useEffect(() => {
    const supabase = supabaseRef.current;
    if (!supabase || !meId) return;

    let isMounted = true;
    let channel: RealtimeChannel | null = null;
    let reconnectAttempts = 0;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let subscribeEpoch = 0;

    // Load a fresh snapshot before/while the channel connects so the bell stays
    // authoritative even if the first realtime event has not yet arrived.
    const loadInitial = async () => {
      const { data } = await supabase
        .from('notifications')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50);
      if (!isMounted) return;
      if (data) {
        setNotifications((prev) => {
          const map = new Map<string, NotificationRow>();
          for (const n of data as NotificationRow[]) {
            map.set(n.id, n);
          }
          for (const n of prev) {
            const incoming = map.get(n.id);
            if (!incoming) {
              map.set(n.id, n);
              continue;
            }
            map.set(n.id, {
              // A table read cannot know whether the linked contract still exists, nor
              // what a contract-linked row is about when its producer did not say; both
              // came from the server list (`listMyNotifications`).
              ...withDescription(incoming, n),
              // Preserve local optimistic read state.
              read_at: n.read_at !== null && incoming.read_at === null ? n.read_at : incoming.read_at,
            });
          }
          return Array.from(map.values()).sort(byCreatedAtDesc);
        });
      }
    };

    const scheduleReconnect = () => {
      if (!isMounted) return;
      if (reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
        setConnectionStatus('error');
        return;
      }
      const delay = backoffDelay(reconnectAttempts);
      reconnectAttempts += 1;
      setConnectionStatus('reconnecting');
      reconnectTimer = setTimeout(() => {
        if (!isMounted) return;
        subscribe();
      }, delay);
    };

    const subscribe = () => {
      if (!isMounted) return;
      const epoch = ++subscribeEpoch;

      // Tear down any previous channel before creating a fresh one.
      if (channel) {
        void supabase.removeChannel(channel);
        channel = null;
      }

      const nextChannel = supabase
        .channel(uniqueRealtimeTopic(`notifications:${meId}`))
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: DB_SCHEMA,
            table: 'notifications',
            filter: `user_id=eq.${meId}`,
          },
          (payload) =>
            applyInsert(
              payload as RealtimePostgresChangesPayload<NotificationRow>,
            ),
        )
        // Read-state changes. See `applyUpdate` for why this is not optional:
        // without it the header bell and the notification list hold divergent
        // state and the badge survives "Mark all read" until a page reload.
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: DB_SCHEMA,
            table: 'notifications',
            filter: `user_id=eq.${meId}`,
          },
          (payload) =>
            applyUpdate(
              payload as RealtimePostgresChangesPayload<NotificationRow>,
            ),
        );

      channel = nextChannel;
      nextChannel.subscribe((status) => {
        if (!isMounted || channel !== nextChannel || epoch !== subscribeEpoch) return;
        switch (status) {
          case 'SUBSCRIBED':
            // Fresh snapshot on (re)connect avoids missing notifications that
            // arrived while the channel was down.
            reconnectAttempts = 0;
            setConnectionStatus('live');
            void loadInitial();
            break;
          case 'CHANNEL_ERROR':
          case 'TIMED_OUT':
          case 'CLOSED':
            channel = null;
            void supabase.removeChannel(nextChannel);
            scheduleReconnect();
            break;
        }
      });
    };

    setConnectionStatus('connecting');
    void loadInitial();
    subscribe();

    return () => {
      isMounted = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (channel) supabase.removeChannel(channel);
    };
  }, [meId, applyInsert, applyUpdate]);

  const unreadCount = useMemo(
    () => notifications.reduce((acc, n) => (n.read_at === null ? acc + 1 : acc), 0),
    [notifications],
  );

  return {
    notifications,
    unreadCount,
    connectionStatus,
    markReadLocal,
    markAllReadLocal,
    markUnreadLocal,
  };
}
