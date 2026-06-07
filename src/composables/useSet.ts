/**
 * Vue composable for upserting FlexDB items at caller-supplied keys.
 *
 * @module
 */

// ─────────────────────────────────────────────────────────────────────────────
//  FlexDB Vue SDK · useSet
//  Mutation composable for upserting items at a caller-supplied key.
//  Delegates to FlexDBClient.set() from @arctics/flex-db-sdk.
// ─────────────────────────────────────────────────────────────────────────────

import { ref, readonly } from "vue";

import { useFlexDB } from "../plugin.ts";
import type { SearchParams, SetResult, UseMutationState } from "../core/types.ts";

// ── Options & Args ─────────────────────────────────────────────────────────

/**
 * Options for {@link useSet}.
 */
export interface UseSetOptions {
  /**
   * Namespace override for this composable.
   * Falls back to the namespace set via {@link FlexDBPlugin} or {@link FlexDBProvider}.
   */
  namespace?: string;
}

/**
 * Arguments passed to the `execute` function returned by {@link useSet}.
 */
export interface SetArgs {
  /**
   * The key to store the item under.
   * If the key already exists, the stored value is **fully replaced**.
   */
  key: string;
  /**
   * The data to store. Any JSON-serialisable value.
   * Fully replaces any previously stored value — this is not a partial update.
   */
  value: unknown;
  /**
   * Fields to index as searchable properties (`sp`).
   * Fully replaces the previously stored search params for this key.
   *
   * @example
   * ```ts
   * sp: { age: 26, role: "admin" }
   * ```
   */
  sp?: SearchParams;
}

// ── Composable ─────────────────────────────────────────────────────────────

/**
 * Mutation composable for **upserting** (create-or-overwrite) an item at a
 * caller-supplied key.
 *
 * - If the key does **not** exist, a new item is created.
 * - If the key **already** exists, the stored value is replaced entirely.
 *   Pass the full object every time — this is **not** a partial update.
 *
 * Use {@link useCreate} when you want the server to generate the key.
 *
 * @param options - Optional namespace override. See {@link UseSetOptions}.
 * @returns {@link UseMutationState} with `execute`, `reset`, and reactive `data`,
 *          `loading`, and `error`.
 *
 * @example Edit form with upsert on save
 * ```vue
 * <script setup lang="ts">
 * import { useSet } from "@arctics/flex-db-vue";
 *
 * const props = defineProps<{ userId: string }>();
 * const { execute, loading, error } = useSet({ namespace: "users" });
 *
 * async function save(name: string, age: number) {
 *   await execute({ key: props.userId, value: { name, age }, sp: { age } });
 * }
 * </script>
 *
 * <template>
 *   <p v-if="error">{{ error.message }}</p>
 *   <button :disabled="loading" @click="save(name, age)">
 *     {{ loading ? "Saving…" : "Save" }}
 *   </button>
 * </template>
 * ```
 */
export function useSet(
  options?: UseSetOptions,
): UseMutationState<SetArgs, SetResult> {
  const client    = useFlexDB();
  const namespace = options?.namespace;

  const data    = ref<SetResult | null>(null);
  const loading = ref(false);
  const error   = ref<Error | null>(null);

  async function execute(args: SetArgs): Promise<SetResult> {
    loading.value = true;
    error.value   = null;
    try {
      const result  = await client.set(args.key, args.value, { namespace, sp: args.sp });
      data.value    = result;
      return result;
    } catch (err) {
      const e     = err as Error;
      error.value = e;
      throw e;
    } finally {
      loading.value = false;
    }
  }

  function reset(): void {
    data.value    = null;
    error.value   = null;
    loading.value = false;
  }

  return {
    data:    readonly(data),
    loading: readonly(loading),
    error:   readonly(error),
    execute,
    reset,
  };
}
