/**
 * TypeScript contracts for the FlexDB Vue SDK.
 *
 * All base types (client options, search params, filters, errors, and operation
 * results) are re-exported directly from `@arctics/flex-db-sdk` so there is a
 * single authoritative source of truth. This file adds only the Vue-specific
 * composable state interfaces that have no equivalent in the base SDK.
 *
 * You rarely need to import from this module directly — prefer the root
 * `@arctics/flex-db-vue` package import instead.
 *
 * @module
 */

import type { Ref, DeepReadonly } from "vue";
import type { FlexDBError, FlexDBNetworkError } from "@arctics/flex-db-sdk";

// ── Re-exports from base SDK ───────────────────────────────────────────────

export type {
  // Config
  RetryConfig,
  FlexDBClientOptions,

  // Operation options
  OperationOptions,
  CreateOptions,
  SetOptions,
  GetOptions,
  DeleteOptions,
  ListOptions,
  SearchOptions,

  // Data shapes
  SearchParams,
  Filters,
  FilterOperators,

  // Bulk items
  BulkCreateItem,
  BulkSetItem,

  // Results
  HealthResult,
  CreateResult,
  SetResult,
  GetResult,
  DeleteResult,
  ListIdsResult,
  ListItemsResult,
  BulkGetItem,
  BulkGetResult,
  BulkCreateResultItem,
  BulkCreateResult,
  BulkSetResultItem,
  BulkSetResult,
  BulkDeleteResult,
} from "@arctics/flex-db-sdk";

export { FlexDBError, FlexDBNetworkError } from "@arctics/flex-db-sdk";

/**
 * Configuration object passed to {@link FlexDBPlugin} or {@link FlexDBProvider}.
 * Alias for `FlexDBClientOptions` from the base SDK.
 *
 * @example
 * ```ts
 * const config: FlexDBConfig = {
 *   apiKey:    import.meta.env.VITE_FLEXDB_KEY,
 *   baseUrl:   "https://eu.flex.arctics.dev",
 *   namespace: "users",
 *   retry:     { times: 3, delay: 10 },
 * };
 * ```
 */
export type { FlexDBClientOptions as FlexDBConfig } from "@arctics/flex-db-sdk";

// ── Shared error type ──────────────────────────────────────────────────────

/**
 * Union of all error types that can appear in composable `error` refs.
 * Both {@link FlexDBError} and {@link FlexDBNetworkError} extend `Error`, so
 * `instanceof Error` always holds. Use `instanceof FlexDBError` to check for
 * server-returned errors with a stable `.code` string.
 */
export type FlexDBComposableError = FlexDBError | FlexDBNetworkError | Error;

// ── Vue composable state shapes ────────────────────────────────────────────

/**
 * Base state shape shared by every FlexDB composable.
 *
 * All fields are readonly refs so templates bind reactively without extra
 * unwrapping. Never assign to `data.value` / `loading.value` / `error.value`
 * directly — use the provided functions (`refetch`, `execute`, `reset`, etc.)
 * to drive state changes.
 *
 * ```vue
 * <template>
 *   <div v-if="loading">Loading…</div>
 *   <div v-else-if="error">{{ error.message }}</div>
 *   <div v-else>{{ data?.name }}</div>
 * </template>
 * ```
 *
 * - `data` starts as `null` and is populated after the first successful
 *   operation. It **persists** across subsequent fetches so the UI never
 *   flashes to empty while a background refresh is in progress.
 * - `loading` is `true` only while a request is in-flight.
 * - `error` holds the most recent failure, or `null` if the last call
 *   succeeded.
 */
export interface HookState<T> {
  /** The result of the last successful operation, or `null` if never run. */
  readonly data: DeepReadonly<Ref<T | null>>;
  /** `true` while a request is currently in-flight. */
  readonly loading: DeepReadonly<Ref<boolean>>;
  /**
   * The last error, or `null` if the most recent call succeeded.
   * May be a {@link FlexDBError} (server error with a `.code`), a
   * {@link FlexDBNetworkError} (no response received), or a plain `Error`.
   * All three extend `Error`, so `error.value instanceof Error` always holds.
   */
  readonly error: DeepReadonly<Ref<Error | null>>;
}

/**
 * State returned by {@link useGet}.
 *
 * Extends {@link HookState} with a `refetch` function for manual re-fetching.
 *
 * @example
 * ```ts
 * const { data, loading, error, refetch } = useGet<User>(userId);
 * ```
 */
export interface UseGetState<T> extends HookState<T> {
  /**
   * Manually triggers a fresh fetch for the current key.
   * Cancels any in-flight request before starting the new one.
   */
  refetch(): void;
}

/**
 * State returned by mutation composables: {@link useCreate}, {@link useSet},
 * {@link useDelete}, {@link useBulkCreate}, {@link useBulkSet},
 * {@link useBulkDelete}.
 *
 * `execute` is safe to call multiple times. Each call cancels nothing (mutations
 * are not cancellable) — they are fire-and-forget from the caller's perspective,
 * with result state updated reactively.
 *
 * `reset` clears `data` and `error`, returning the composable to its idle state.
 *
 * @example
 * ```ts
 * const { execute, loading, data, error, reset } = useCreate({ namespace: "users" });
 * ```
 */
export interface UseMutationState<TArgs, TResult> extends HookState<TResult> {
  /**
   * Triggers the mutation with `args`.
   * Returns the result directly and also updates `data` reactively.
   * On failure, sets `error` reactively **and** re-throws.
   */
  execute(args: TArgs): Promise<TResult>;
  /**
   * Clears `data`, `error`, and `loading`, returning the composable to its
   * idle state. Does not cancel in-flight requests.
   */
  reset(): void;
}

/**
 * State returned by {@link useList}, {@link useListHydrated},
 * {@link useSearch}, and {@link useSearchHydrated}.
 *
 * Implements a "load more" / infinite-scroll pattern:
 * - `data` accumulates items across pages — it never resets on `fetchMore`.
 * - Call `fetch()` to reset to page 1 (e.g. when filters change).
 * - Call `fetchMore()` to append the next page.
 * - `hasMore` tells you whether there is another page available server-side.
 *
 * @example
 * ```vue
 * <script setup>
 * const { data, loading, hasMore, fetchMore } = useList({ namespace: 'users' });
 * </script>
 *
 * <template>
 *   <ul><li v-for="id in data" :key="id">{{ id }}</li></ul>
 *   <button v-if="hasMore" :disabled="loading" @click="fetchMore">Load more</button>
 * </template>
 * ```
 */
export interface PaginatedState<T> extends HookState<T[]> {
  /**
   * Opaque cursor token from the last page fetch.
   * `undefined` before the first fetch or when on the last page.
   * You rarely need this directly — `fetchMore` manages it internally.
   */
  readonly cursor: DeepReadonly<Ref<string | undefined>>;
  /** `true` when the server has more pages available beyond the current `data`. */
  readonly hasMore: DeepReadonly<Ref<boolean>>;
  /**
   * Fetches the first page and **replaces** `data`.
   * Called automatically on mount (unless `enabled` is `false`).
   * Call manually to reset after a filter or namespace change.
   */
  fetch(): void;
  /**
   * Fetches the next page and **appends** its items to `data`.
   * No-op when `hasMore` is `false` or `cursor` is not yet set.
   */
  fetchMore(): void;
}
