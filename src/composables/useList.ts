/**
 * Vue composables for paginated listing of FlexDB items.
 *
 * @module
 */

// ─────────────────────────────────────────────────────────────────────────────
//  FlexDB Vue SDK · useList / useListHydrated
//  Paginated list composables with "load more" / infinite scroll.
//  data accumulates across pages — never resets on fetchMore.
//  In-flight requests are cancelled on unmount and on each new fetch.
//  Delegates to FlexDBClient.list() from @arctics/flex-db-sdk.
// ─────────────────────────────────────────────────────────────────────────────

import { ref, readonly, watch, toValue, onUnmounted } from "vue";
import type { MaybeRefOrGetter, Ref, DeepReadonly } from "vue";

import { useFlexDB }         from "../plugin.ts";
import type { PaginatedState } from "../core/types.ts";

// ── useList ────────────────────────────────────────────────────────────────

/**
 * Options for {@link useList}.
 */
export interface UseListOptions {
  /**
   * Namespace override for this composable.
   * Accepts a plain string, a `Ref<string>`, or a getter `() => string`.
   * Falls back to the namespace set via {@link FlexDBPlugin} or {@link FlexDBProvider}.
   */
  namespace?: MaybeRefOrGetter<string | undefined>;
  /**
   * Number of item keys to return per page. Max 1000.
   * Accepts a plain number, a `Ref<number>`, or a getter `() => number`.
   * @default 50
   */
  limit?: MaybeRefOrGetter<number | undefined>;
  /**
   * When `false`, the composable will **not** auto-fetch on mount.
   * Call `fetch()` manually to trigger the first page load.
   * Accepts a plain boolean, a `Ref<boolean>`, or a getter `() => boolean`.
   * @default true
   */
  enabled?: MaybeRefOrGetter<boolean>;
}

/**
 * Lists item **keys** in the namespace with built-in cursor pagination.
 *
 * - **Auto-fetches** the first page on mount (unless `enabled` is `false`).
 * - `fetch()` resets to page 1 and **replaces** `data`.
 * - `fetchMore()` fetches the next page and **appends** to `data`.
 * - `hasMore` is `true` when more pages are available server-side.
 * - **Cancels** the in-flight request when the component unmounts.
 * - All options accept `Ref` or getter for reactive configuration.
 *
 * > **Write-buffer lag**: items written within the last ~60 seconds may not
 * > appear in list results. This is intentional server behaviour, not a bug.
 *
 * When you need full item objects instead of just keys, use
 * {@link useListHydrated} (limit must be ≤ 50).
 *
 * @param options - Namespace, page size, and enabled flag. See {@link UseListOptions}.
 * @returns {@link PaginatedState} with reactive `data`, `loading`, `error`, `cursor`,
 *          `hasMore`, `fetch`, and `fetchMore`.
 *
 * @example Infinite scroll list
 * ```vue
 * <script setup lang="ts">
 * import { useList } from "@arctics/flex-db-vue";
 *
 * const { data, loading, error, hasMore, fetchMore } = useList({
 *   namespace: "users",
 *   limit:     20,
 * });
 * </script>
 *
 * <template>
 *   <ul><li v-for="id in data" :key="id">{{ id }}</li></ul>
 *   <div v-if="loading">Loading…</div>
 *   <p v-if="error">{{ error.message }}</p>
 *   <button v-if="hasMore" :disabled="loading" @click="fetchMore">Load more</button>
 * </template>
 * ```
 */
export function useList(options?: UseListOptions): PaginatedState<string> {
  const client = useFlexDB();

  const data    = ref<string[] | null>(null);
  const loading = ref(false);
  const error   = ref<Error | null>(null);
  const cursor  = ref<string | undefined>(undefined);
  const hasMore = ref(false);

  let controller: AbortController | null = null;

  async function doFetch(): Promise<void> {
    controller?.abort();
    controller = new AbortController();

    loading.value = true;
    error.value   = null;

    try {
      const result = await client.list({
        namespace: toValue(options?.namespace),
        limit:     toValue(options?.limit),
        cursor:    undefined,
        hydrate:   false,
        signal:    controller.signal,
      });
      data.value    = result.keys;
      cursor.value  = result.cursor ?? undefined;
      hasMore.value = result.cursor !== null;
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      error.value = err as Error;
    } finally {
      if (!controller.signal.aborted) loading.value = false;
    }
  }

  async function doFetchMore(): Promise<void> {
    if (!cursor.value) return;

    controller?.abort();
    controller = new AbortController();

    loading.value = true;
    error.value   = null;

    try {
      const result = await client.list({
        namespace: toValue(options?.namespace),
        limit:     toValue(options?.limit),
        cursor:    cursor.value,
        hydrate:   false,
        signal:    controller.signal,
      });
      data.value    = [...(data.value ?? []), ...result.keys];
      cursor.value  = result.cursor ?? undefined;
      hasMore.value = result.cursor !== null;
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      error.value = err as Error;
    } finally {
      if (!controller.signal.aborted) loading.value = false;
    }
  }

  watch(
    [
      () => toValue(options?.namespace),
      () => toValue(options?.limit),
      () => toValue(options?.enabled) ?? true,
    ],
    ([, , enabled]) => {
      if (!enabled) return;
      doFetch();
    },
    { immediate: true },
  );

  onUnmounted(() => {
    controller?.abort();
  });

  return {
    data:      readonly(data),
    loading:   readonly(loading),
    error:     readonly(error),
    cursor:    readonly(cursor),
    hasMore:   readonly(hasMore),
    fetch:     doFetch,
    fetchMore: doFetchMore,
  };
}

// ── useListHydrated ────────────────────────────────────────────────────────

/**
 * Options for {@link useListHydrated}.
 */
export interface UseListHydratedOptions {
  /**
   * Namespace override for this composable.
   * Accepts a plain string, a `Ref<string>`, or a getter `() => string`.
   * Falls back to the namespace set via {@link FlexDBPlugin} or {@link FlexDBProvider}.
   */
  namespace?: MaybeRefOrGetter<string | undefined>;
  /**
   * Number of full objects to return per page.
   * **Maximum 50** — server constraint for hydrated responses.
   * Values above 50 are silently clamped to 50.
   * @default 20
   */
  limit?: MaybeRefOrGetter<number | undefined>;
  /**
   * When `false`, the composable will **not** auto-fetch on mount.
   * Call `fetch()` manually to trigger the first page load.
   * @default true
   */
  enabled?: MaybeRefOrGetter<boolean>;
}

/**
 * Lists items and returns their **full data objects** (not just keys).
 *
 * Identical behaviour to {@link useList} but each page item is
 * `{ key: string; data: T }` instead of a bare string key.
 *
 * The server only supports full-object hydration when `limit` ≤ 50.
 * Values above 50 are **silently clamped** to 50.
 *
 * Supply the data type as a generic parameter for a fully-typed `data` ref:
 * ```ts
 * const { data } = useListHydrated<User>({ namespace: "users" });
 * // data.value is { key: string; data: User }[] | null
 * ```
 *
 * > **Write-buffer lag**: items written within the last ~60 seconds may not
 * > appear in list results. This is intentional server behaviour, not a bug.
 *
 * @param options - Namespace, page size (max 50), and enabled flag.
 * @returns {@link PaginatedState} where each item is `{ key: string; data: T }`.
 *
 * @example Render a card grid with full item data
 * ```vue
 * <script setup lang="ts">
 * import { useListHydrated } from "@arctics/flex-db-vue";
 *
 * interface User { name: string; avatarUrl: string; }
 *
 * const { data, loading, hasMore, fetchMore } = useListHydrated<User>({
 *   namespace: "users",
 *   limit:     20,
 * });
 * </script>
 *
 * <template>
 *   <div class="grid">
 *     <UserCard
 *       v-for="{ key, data: user } in data"
 *       :key="key"
 *       :user="user"
 *     />
 *   </div>
 *   <div v-if="loading">Loading…</div>
 *   <button v-if="hasMore" @click="fetchMore">Load more</button>
 * </template>
 * ```
 */
export function useListHydrated<T = unknown>(
  options?: UseListHydratedOptions,
): PaginatedState<{ key: string; data: T }> {
  const client = useFlexDB();

  const data    = ref<{ key: string; data: T }[] | null>(null);
  const loading = ref(false);
  const error   = ref<Error | null>(null);
  const cursor  = ref<string | undefined>(undefined);
  const hasMore = ref(false);

  let controller: AbortController | null = null;

  function resolvedLimit(): number {
    return Math.min(toValue(options?.limit) ?? 20, 50);
  }

  async function doFetch(): Promise<void> {
    controller?.abort();
    controller = new AbortController();

    loading.value = true;
    error.value   = null;

    try {
      const result = await client.list<T>({
        namespace: toValue(options?.namespace),
        limit:     resolvedLimit(),
        cursor:    undefined,
        hydrate:   true,
        signal:    controller.signal,
      });
      data.value    = result.items;
      cursor.value  = result.cursor ?? undefined;
      hasMore.value = result.cursor !== null;
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      error.value = err as Error;
    } finally {
      if (!controller.signal.aborted) loading.value = false;
    }
  }

  async function doFetchMore(): Promise<void> {
    if (!cursor.value) return;

    controller?.abort();
    controller = new AbortController();

    loading.value = true;
    error.value   = null;

    try {
      const result = await client.list<T>({
        namespace: toValue(options?.namespace),
        limit:     resolvedLimit(),
        cursor:    cursor.value,
        hydrate:   true,
        signal:    controller.signal,
      });
      data.value    = [...(data.value ?? []), ...result.items] as unknown as NonNullable<typeof data.value>;
      cursor.value  = result.cursor ?? undefined;
      hasMore.value = result.cursor !== null;
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      error.value = err as Error;
    } finally {
      if (!controller.signal.aborted) loading.value = false;
    }
  }

  watch(
    [
      () => toValue(options?.namespace),
      () => toValue(options?.limit),
      () => toValue(options?.enabled) ?? true,
    ],
    ([, , enabled]) => {
      if (!enabled) return;
      doFetch();
    },
    { immediate: true },
  );

  onUnmounted(() => {
    controller?.abort();
  });

  return {
    data:      readonly(data) as unknown as DeepReadonly<Ref<{ key: string; data: T }[] | null>>,
    loading:   readonly(loading),
    error:     readonly(error),
    cursor:    readonly(cursor),
    hasMore:   readonly(hasMore),
    fetch:     doFetch,
    fetchMore: doFetchMore,
  };
}
