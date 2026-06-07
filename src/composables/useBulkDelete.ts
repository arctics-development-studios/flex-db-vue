/**
 * Vue composable for bulk-deleting FlexDB items in a single request.
 *
 * @module
 */

// ─────────────────────────────────────────────────────────────────────────────
//  FlexDB Vue SDK · useBulkDelete
//  Deletes multiple items in parallel across all storage tiers.
//  Non-existent keys are silently skipped (idempotent).
//  Delegates to FlexDBClient.bulkDelete() from @arctics/flex-db-sdk.
// ─────────────────────────────────────────────────────────────────────────────

import { ref, readonly } from "vue";

import { useFlexDB } from "../plugin.ts";
import type { BulkDeleteResult, UseMutationState } from "../core/types.ts";

// ── Options & Args ─────────────────────────────────────────────────────────

/**
 * Options for {@link useBulkDelete}.
 */
export interface UseBulkDeleteOptions {
  /**
   * Namespace override for this composable.
   * Falls back to the namespace set via {@link FlexDBPlugin} or {@link FlexDBProvider}.
   */
  namespace?: string;
}

/**
 * Arguments passed to `execute` in {@link useBulkDelete}.
 */
export interface BulkDeleteArgs {
  /**
   * Array of object keys to permanently delete.
   * Maximum item count is configured per deployment (default 100).
   * Non-existent keys are silently skipped.
   */
  keys: string[];
  /** Per-call namespace override. Falls back to the composable-level then plugin default. */
  namespace?: string;
}

// ── Composable ─────────────────────────────────────────────────────────────

/**
 * Permanently removes multiple items in a single parallel request.
 *
 * Each key is deleted from all storage tiers simultaneously. Non-existent
 * keys are **silently skipped** — no error is returned for missing keys.
 *
 * This operation is **irreversible**. Both item data and all associated
 * search index entries are deleted.
 *
 * @param options - Namespace override. See {@link UseBulkDeleteOptions}.
 * @returns {@link UseMutationState} with `execute`, `reset`, and reactive `data`,
 *          `loading`, and `error`.
 *
 * @example Delete all selected items
 * ```vue
 * <script setup lang="ts">
 * import { ref }          from "vue";
 * import { useBulkDelete } from "@arctics/flex-db-vue";
 *
 * const selected = ref<string[]>([]);
 * const { execute, loading, error } = useBulkDelete({ namespace: "users" });
 *
 * async function deleteSelected() {
 *   await execute({ keys: selected.value });
 *   selected.value = [];
 * }
 * </script>
 *
 * <template>
 *   <p v-if="error">{{ error.message }}</p>
 *   <button
 *     :disabled="loading || selected.length === 0"
 *     @click="deleteSelected"
 *   >
 *     {{ loading ? "Deleting…" : `Delete ${selected.length} items` }}
 *   </button>
 * </template>
 * ```
 */
export function useBulkDelete(
  options?: UseBulkDeleteOptions,
): UseMutationState<BulkDeleteArgs, BulkDeleteResult> {
  const client = useFlexDB();

  const data    = ref<BulkDeleteResult | null>(null);
  const loading = ref(false);
  const error   = ref<Error | null>(null);

  async function execute(args: BulkDeleteArgs): Promise<BulkDeleteResult> {
    loading.value = true;
    error.value   = null;
    try {
      const result = await client.bulkDelete(
        args.keys,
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
