/**
 * Vue composable for bulk-creating up to 100 FlexDB items in a single request.
 *
 * @module
 */

// ─────────────────────────────────────────────────────────────────────────────
//  FlexDB Vue SDK · useBulkCreate
//  Creates up to 100 items in parallel with server-generated NanoID keys.
//  Delegates to FlexDBClient.bulkCreate() from @arctics/flex-db-sdk.
// ─────────────────────────────────────────────────────────────────────────────

import { ref, readonly } from "vue";

import { useFlexDB } from "../plugin.ts";
import type { SearchParams, BulkCreateResult, UseMutationState } from "../core/types.ts";

// ── Options & Args ─────────────────────────────────────────────────────────

/**
 * Options for {@link useBulkCreate}.
 */
export interface UseBulkCreateOptions {
  /**
   * Namespace override for this composable.
   * Falls back to the namespace set via {@link FlexDBPlugin} or {@link FlexDBProvider}.
   */
  namespace?: string;
}

/**
 * Arguments passed to `execute` in {@link useBulkCreate}.
 */
export interface BulkCreateArgs {
  /**
   * Array of items to create. Each receives a server-generated NanoID key.
   * Maximum item count is configured per deployment (default 100).
   * Returns `ERR_BULK_TOO_LARGE` if exceeded.
   */
  items: Array<{
    /** Any JSON-serialisable value to store. */
    data: unknown;
    /** Key-value pairs to index as searchable properties for future queries. */
    sp?: SearchParams;
  }>;
  /** Per-call namespace override. Falls back to the composable-level then plugin default. */
  namespace?: string;
}

// ── Composable ─────────────────────────────────────────────────────────────

/**
 * Creates multiple items in a single parallel request, each with a
 * **server-generated** NanoID key.
 *
 * `execute` returns {@link BulkCreateResult} containing per-item results in
 * the same order as `items`. Each result has `ok`, and `id` on success.
 *
 * Total cost is charged **before** any writes. Partial failures still consume
 * quota — check each item's `ok` flag individually.
 *
 * @param options - Namespace override. See {@link UseBulkCreateOptions}.
 * @returns {@link UseMutationState} with `execute`, `reset`, and reactive `data`,
 *          `loading`, and `error`.
 *
 * @example Import a batch of records
 * ```vue
 * <script setup lang="ts">
 * import { useBulkCreate } from "@arctics/flex-db-vue";
 *
 * const { execute, loading, data, error } = useBulkCreate({ namespace: "users" });
 *
 * async function handleImport(records: UserRecord[]) {
 *   const { items } = await execute({
 *     items: records.map(r => ({
 *       data: { name: r.name, age: r.age },
 *       sp:   { age: r.age, role: r.role },
 *     })),
 *   });
 *   const keys = items.filter(i => i.ok).map(i => i.id!);
 *   console.log("Created keys:", keys);
 * }
 * </script>
 *
 * <template>
 *   <p v-if="error">{{ error.message }}</p>
 *   <p v-if="data">Created {{ data.items.filter(i => i.ok).length }} items.</p>
 *   <button :disabled="loading" @click="handleImport(records)">
 *     {{ loading ? "Importing…" : "Import" }}
 *   </button>
 * </template>
 * ```
 */
export function useBulkCreate(
  options?: UseBulkCreateOptions,
): UseMutationState<BulkCreateArgs, BulkCreateResult> {
  const client = useFlexDB();

  const data    = ref<BulkCreateResult | null>(null);
  const loading = ref(false);
  const error   = ref<Error | null>(null);

  async function execute(args: BulkCreateArgs): Promise<BulkCreateResult> {
    loading.value = true;
    error.value   = null;
    try {
      const result = await client.bulkCreate(
        args.items.map((i) => ({ data: i.data, sp: i.sp })),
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
