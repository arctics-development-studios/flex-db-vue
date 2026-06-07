/**
 * Vue composables for reactive, paginated search over indexed FlexDB items.
 *
 * @module
 */

// ─────────────────────────────────────────────────────────────────────────────
//  FlexDB Vue SDK · useSearch / useSearchHydrated
//  Reactive search composables with filter support and pagination.
//  Re-runs automatically when filters or options change.
//  In-flight requests are cancelled on unmount and on each new fetch.
//  Delegates to FlexDBClient.search() from @arctics/flex-db-sdk.
// ─────────────────────────────────────────────────────────────────────────────

import { ref, readonly, watch, toValue, onUnmounted } from "vue";
import type { MaybeRefOrGetter, Ref, DeepReadonly } from "vue";

import { useFlexDB }                     from "../plugin.ts";
import type { Filters, PaginatedState } from "../core/types.ts";

// ── useSearch ──────────────────────────────────────────────────────────────

/**
 * Options for {@link useSearch}.
 */
export interface UseSearchOptions {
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
   * When `false`, the composable will **not** auto-run on mount or when
   * `filters` changes. Call `fetch()` manually to trigger the first search.
   * @default true
   */
  enabled?: MaybeRefOrGetter<boolean>;
}

/**
 * Searches indexed items and keeps your UI in sync whenever filters change.
 *
 * - **Reactive** — re-runs automatically when the `filters` argument changes
 *   (pass a `computed` or reactive getter for automatic re-search).
 * - **Paginated** — `fetchMore()` appends the next page to `data`.
 * - **Cancels** in-flight requests on unmount and when superseded by a new fetch.
 * - All options accept `Ref` or getter for reactive configuration.
 *
 * Items must have been written with `sp` for the queried fields to be available.
 * See {@link useCreate} and {@link useSet}.
 *
 * > **Write-buffer lag**: items written within the last ~60 seconds may not
 * > appear in search results. This is intentional server behaviour, not a bug.
 *
 * ### Making filters reactive
 *
 * `filters` is observed by reference. Pass a `computed` ref or a getter so
 * the search re-runs when filter values change:
 *
 * ```ts
 * // ✅ Reactive — search re-runs when minPrice changes
 * const minPrice = ref(0);
 * const filters = computed(() => ({ price: { gte: minPrice.value } }));
 * const { data } = useSearch(filters, { namespace: "products" });
 *
 * // ✅ Getter form
 * const { data } = useSearch(() => ({ price: { gte: minPrice.value } }), { namespace: "products" });
 *
 * // ❌ Plain object — not reactive, search will never re-run on change
 * const { data } = useSearch({ price: { gte: minPrice.value } }, { namespace: "products" });
 * ```
 *
 * @param filters - Filter predicates evaluated server-side. See {@link Filters}.
 *                  Accepts a plain object, `Ref<Filters>`, or getter `() => Filters`.
 * @param options - Namespace, page size, and enabled flag.
 * @returns {@link PaginatedState} with reactive `data`, `loading`, `error`, `cursor`,
 *          `hasMore`, `fetch`, and `fetchMore`.
 *
 * @example Reactive product search with price filter
 * ```vue
 * <script setup lang="ts">
 * import { ref, computed } from "vue";
 * import { useSearch }     from "@arctics/flex-db-vue";
 *
 * const minPrice = ref(0);
 * const filters = computed(() => ({
 *   price:    { gte: minPrice.value },
 *   category: { eq: "electronics" },
 * }));
 *
 * const { data, loading, hasMore, fetchMore } = useSearch(filters, {
 *   namespace: "products",
 *   limit:     20,
 * });
 * </script>
 *
 * <template>
 *   <input v-model.number="minPrice" type="number" />
 *   <ul><li v-for="id in data" :key="id">{{ id }}</li></ul>
 *   <div v-if="loading">Searching…</div>
 *   <button v-if="hasMore" :disabled="loading" @click="fetchMore">Load more</button>
 * </template>
 * ```
 */
export function useSearch(
  filters:  MaybeRefOrGetter<Filters>,
  options?: UseSearchOptions,
): PaginatedState<string> {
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
      const result = await client.search({
        filters:   toValue(filters),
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
      const result = await client.search({
        filters:   toValue(filters),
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

  // filters is in the dep list — changing filters resets to page 1
  watch(
    [
      () => toValue(filters),
      () => toValue(options?.namespace),
      () => toValue(options?.limit),
      () => toValue(options?.enabled) ?? true,
    ],
    ([, , , enabled]) => {
      if (!enabled) return;
      doFetch();
    },
    { immediate: true, deep: true },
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

// ── useSearchHydrated ──────────────────────────────────────────────────────

/**
 * Options for {@link useSearchHydrated}.
 */
export interface UseSearchHydratedOptions {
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
   * When `false`, the composable will **not** auto-run on mount or when
   * `filters` changes. Call `fetch()` manually to trigger the first search.
   * @default true
   */
  enabled?: MaybeRefOrGetter<boolean>;
}

/**
 * Searches items and returns their **full data objects** (not just keys).
 *
 * Identical behaviour to {@link useSearch} but each page item is
 * `{ key: string; data: T }` instead of a bare string key.
 *
 * The server only supports full-object hydration when `limit` ≤ 50.
 * Values above 50 are **silently clamped** to 50.
 *
 * Like {@link useSearch}, pass `filters` as a `computed` or getter so the
 * search re-runs reactively when filter values change.
 *
 * > **Write-buffer lag**: items written within the last ~60 seconds may not
 * > appear in search results. This is intentional server behaviour, not a bug.
 *
 * @param filters - Filter predicates. Accepts a plain object, `Ref<Filters>`,
 *                  or getter `() => Filters`.
 * @param options - Namespace, page size (max 50), and enabled flag.
 * @returns {@link PaginatedState} where each item is `{ key: string; data: T }`.
 *
 * @example Render search results as cards with full data
 * ```vue
 * <script setup lang="ts">
 * import { computed }          from "vue";
 * import { useSearchHydrated } from "@arctics/flex-db-vue";
 *
 * interface Product { title: string; price: number; }
 *
 * const filters = computed(() => ({ category: { eq: "books" } }));
 * const { data, hasMore, fetchMore } = useSearchHydrated<Product>(filters, {
 *   namespace: "products",
 *   limit:     12,
 * });
 * </script>
 *
 * <template>
 *   <ProductCard
 *     v-for="{ key, data: product } in data"
 *     :key="key"
 *     :product="product"
 *   />
 *   <button v-if="hasMore" @click="fetchMore">Load more</button>
 * </template>
 * ```
 */
export function useSearchHydrated<T = unknown>(
  filters:  MaybeRefOrGetter<Filters>,
  options?: UseSearchHydratedOptions,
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
      const result = await client.search<T>({
        filters:   toValue(filters),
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
      const result = await client.search<T>({
        filters:   toValue(filters),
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
      () => toValue(filters),
      () => toValue(options?.namespace),
      () => toValue(options?.limit),
      () => toValue(options?.enabled) ?? true,
    ],
    ([, , , enabled]) => {
      if (!enabled) return;
      doFetch();
    },
    { immediate: true, deep: true },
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
