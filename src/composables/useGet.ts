/**
 * Vue composable for fetching a single FlexDB item by key.
 *
 * @module
 */

// ─────────────────────────────────────────────────────────────────────────────
//  FlexDB Vue SDK · useGet
//  Fetches a single item by key. Auto-runs on mount and whenever the key,
//  namespace, or enabled flag changes (accepts refs and getters).
//  Cancels in-flight requests on unmount and on each new fetch.
//  Delegates to FlexDBClient.get() from @arctics/flex-db-sdk.
// ─────────────────────────────────────────────────────────────────────────────

import { ref, readonly, watch, toValue, onUnmounted } from "vue";
import type { MaybeRefOrGetter, Ref, DeepReadonly } from "vue";

import { useFlexDB }      from "../plugin.ts";
import type { UseGetState } from "../core/types.ts";

// ── Options ────────────────────────────────────────────────────────────────

/**
 * Options for {@link useGet}.
 */
export interface UseGetOptions {
  /**
   * Namespace override for this composable.
   * Accepts a plain string, a `Ref<string>`, or a getter `() => string`.
   * Falls back to the namespace set via {@link FlexDBPlugin} or {@link FlexDBProvider}.
   */
  namespace?: MaybeRefOrGetter<string | undefined>;
  /**
   * When `false`, the composable will **not** auto-fetch on mount or when
   * `key` changes. Call `refetch()` manually to trigger the first fetch.
   *
   * Accepts a plain boolean, a `Ref<boolean>`, or a getter `() => boolean`.
   *
   * @default true
   *
   * @example Defer until a modal opens
   * ```ts
   * const isOpen = ref(false);
   * const { data } = useGet(userId, { enabled: isOpen });
   * ```
   */
  enabled?: MaybeRefOrGetter<boolean>;
}

// ── Composable ─────────────────────────────────────────────────────────────

/**
 * Fetches a single item by key and keeps your component in sync with reactive
 * state.
 *
 * - **Auto-fetches** on mount and whenever `key`, `namespace`, or `enabled`
 *   changes (any of these may be a `Ref` or getter `() => T`).
 * - **Cancels** the in-flight request when the component unmounts.
 * - **Preserves `data`** across re-fetches so the UI never flashes to empty
 *   while a background refresh is in progress.
 * - **Deferred fetching** is supported via `enabled: false` + manual `refetch()`.
 *
 * Pass the data type as a generic parameter for a fully-typed `data` ref:
 * ```ts
 * const { data } = useGet<User>(userId);
 * // data.value is User | null
 * ```
 *
 * @param key     - The item key to fetch. Accepts a plain string, `Ref<string>`,
 *                  or getter `() => string`. Pass `null` or `undefined` to skip.
 * @param options - Namespace override and `enabled` flag. See {@link UseGetOptions}.
 * @returns {@link UseGetState} with reactive `data`, `loading`, `error`, and `refetch`.
 *
 * @example Basic usage
 * ```vue
 * <script setup lang="ts">
 * import { useGet } from "@arctics/flex-db-vue";
 *
 * interface User { name: string; age: number; }
 *
 * const props = defineProps<{ userId: string }>();
 * const { data, loading, error, refetch } = useGet<User>(() => props.userId, {
 *   namespace: "users",
 * });
 * </script>
 *
 * <template>
 *   <div v-if="loading">Loading…</div>
 *   <div v-else-if="error">Error: {{ error.message }}</div>
 *   <div v-else>
 *     <p>{{ data?.name }}</p>
 *     <button @click="refetch">Refresh</button>
 *   </div>
 * </template>
 * ```
 *
 * @example Reactive key from a ref
 * ```ts
 * const userId = ref<string | null>(null);
 * const { data } = useGet<User>(userId, { namespace: "users" });
 * // No fetch until userId.value is a non-null string
 * ```
 *
 * @example Skip fetch until an ID is known
 * ```ts
 * const { userId } = useAuth(); // may be null before login
 * const { data } = useGet<User>(userId); // no fetch while userId is null
 * ```
 */
export function useGet<T = unknown>(
  key:      MaybeRefOrGetter<string | null | undefined>,
  options?: UseGetOptions,
): UseGetState<T> {
  const client = useFlexDB();

  const data    = ref<T | null>(null);
  const loading = ref(false);
  const error   = ref<Error | null>(null);

  let controller: AbortController | null = null;

  async function runFetch(): Promise<void> {
    const k       = toValue(key);
    const enabled = toValue(options?.enabled) ?? true;

    if (!k || !enabled) return;

    controller?.abort();
    controller = new AbortController();

    loading.value = true;
    error.value   = null;

    try {
      const result = await client.get<T>(k, {
        namespace: toValue(options?.namespace),
        signal:    controller.signal,
      });
      data.value = result.data as T;
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      error.value = err as Error;
    } finally {
      if (!controller.signal.aborted) loading.value = false;
    }
  }

  function refetch(): void {
    runFetch();
  }

  watch(
    [
      () => toValue(key),
      () => toValue(options?.namespace),
      () => toValue(options?.enabled) ?? true,
    ],
    () => { runFetch(); },
    { immediate: true },
  );

  onUnmounted(() => {
    controller?.abort();
  });

  return {
    data:    readonly(data) as unknown as DeepReadonly<Ref<T | null>>,
    loading: readonly(loading),
    error:   readonly(error),
    refetch,
  };
}
