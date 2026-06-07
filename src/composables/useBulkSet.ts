/**
 * Vue composable for bulk-upserting FlexDB items at caller-supplied keys.
 *
 * @module
 */

// ─────────────────────────────────────────────────────────────────────────────
//  FlexDB Vue SDK · useBulkSet
//  Upserts multiple items in parallel at caller-supplied keys.
//  Fully replaces existing values — not a partial merge.
//  Delegates to FlexDBClient.bulkSet() from @arctics/flex-db-sdk.
// ─────────────────────────────────────────────────────────────────────────────

import { ref, readonly } from "vue";

import { useFlexDB } from "../plugin.ts";
import type { SearchParams, BulkSetResult, UseMutationState } from "../core/types.ts";

// ── Options & Args ─────────────────────────────────────────────────────────

/**
 * Options for {@link useBulkSet}.
 */
export interface UseBulkSetOptions {
  /**
   * Namespace override for this composable.
   * Falls back to the namespace set via {@link FlexDBPlugin} or {@link FlexDBProvider}.
   */
  namespace?: string;
}

/**
 * Arguments passed to `execute` in {@link useBulkSet}.
 */
export interface BulkSetArgs {
  /**
   * Array of items to upsert. Each must supply an explicit key.
   * Maximum item count is configured per deployment (default 100).
   * Returns `ERR_BULK_TOO_LARGE` if exceeded.
   */
  items: Array<{
    /** The key to store the item under. Created if absent; fully replaced if it exists. */
    key: string;
    /** Any JSON-serialisable value. Fully replaces any previously stored value. */
    data: unknown;
    /** Fully replaces the previously stored search parameters for this key. */
    sp?: SearchParams;
  }>;
  /** Per-call namespace override. Falls back to the composable-level then plugin default. */
  namespace?: string;
}

// ── Composable ─────────────────────────────────────────────────────────────

/**
 * Upserts multiple items in a single parallel request at **caller-supplied** keys.
 *
 * Each item fully replaces any previously stored value at its key.
 * This is **not** a partial merge — pass the full object every time.
 *
 * `execute` returns {@link BulkSetResult} with per-item `{ ok, error? }` results
 * in the same order as `items`.
 *
 * Total cost is charged **before** any writes. Partial failures still consume
 * quota — check each item's `ok` flag individually.
 *
 * @param options - Namespace override. See {@link UseBulkSetOptions}.
 * @returns {@link UseMutationState} with `execute`, `reset`, and reactive `data`,
 *          `loading`, and `error`.
 *
 * @example Sync a batch of known-key records
 * ```vue
 * <script setup lang="ts">
 * import { useBulkSet } from "@arctics/flex-db-vue";
 *
 * const { execute, loading, error } = useBulkSet({ namespace: "users" });
 *
 * async function syncAll(users: User[]) {
 *   const { items } = await execute({
 *     items: users.map(u => ({
 *       key:  u.id,
 *       data: { name: u.name, age: u.age },
 *       sp:   { role: u.role },
 *     })),
 *   });
 *   const failed = items.filter(i => !i.ok);
 *   if (failed.length) console.warn("Some items failed:", failed);
 * }
 * </script>
 *
 * <template>
 *   <p v-if="error">{{ error.message }}</p>
 *   <button :disabled="loading" @click="syncAll(users)">
 *     {{ loading ? "Syncing…" : "Sync all" }}
 *   </button>
 * </template>
 * ```
 */
export function useBulkSet(
  options?: UseBulkSetOptions,
): UseMutationState<BulkSetArgs, BulkSetResult> {
  const client = useFlexDB();

  const data    = ref<BulkSetResult | null>(null);
  const loading = ref(false);
  const error   = ref<Error | null>(null);

  async function execute(args: BulkSetArgs): Promise<BulkSetResult> {
    loading.value = true;
    error.value   = null;
    try {
      const result = await client.bulkSet(
        args.items.map((i) => ({ key: i.key, data: i.data, sp: i.sp })),
        { namespace: args.namespace ?? options?.namespace },
      );
      data.value = result;
      return result;
    } catch (err) {
      error.value = err as Error;
      throw err;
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
