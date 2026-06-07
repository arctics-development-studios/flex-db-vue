/**
 * Vue composable for permanently removing FlexDB items by key.
 *
 * @module
 */

// ─────────────────────────────────────────────────────────────────────────────
//  FlexDB Vue SDK · useDelete
//  Mutation composable for deleting items by key.
//  Delegates to FlexDBClient.delete() from @arctics/flex-db-sdk.
// ─────────────────────────────────────────────────────────────────────────────

import { ref, readonly } from "vue";

import { useFlexDB } from "../plugin.ts";
import type { DeleteResult, UseMutationState } from "../core/types.ts";

// ── Options & Args ─────────────────────────────────────────────────────────

/**
 * Options for {@link useDelete}.
 */
export interface UseDeleteOptions {
  /**
   * Namespace override for this composable.
   * Falls back to the namespace set via {@link FlexDBPlugin} or {@link FlexDBProvider}.
   */
  namespace?: string;
}

/**
 * Arguments passed to the `execute` function returned by {@link useDelete}.
 */
export interface DeleteArgs {
  /**
   * The key of the item to permanently remove.
   * Both the stored value and its search index entries are deleted.
   */
  key: string;
}

// ── Composable ─────────────────────────────────────────────────────────────

/**
 * Mutation composable for **permanently removing** an item from FlexDB.
 *
 * Deletion is **irreversible** — both the item data and its search index
 * entries are removed from all storage tiers. The server always returns
 * success even if the key did not exist (idempotent).
 *
 * @param options - Optional namespace override. See {@link UseDeleteOptions}.
 * @returns {@link UseMutationState} with `execute`, `reset`, and reactive `data`,
 *          `loading`, and `error`.
 *
 * @example Simple delete button
 * ```vue
 * <script setup lang="ts">
 * import { useDelete } from "@arctics/flex-db-vue";
 *
 * const props = defineProps<{ itemKey: string }>();
 * const { execute, loading, error } = useDelete({ namespace: "users" });
 * </script>
 *
 * <template>
 *   <p v-if="error">{{ error.message }}</p>
 *   <button :disabled="loading" @click="execute({ key: props.itemKey })">
 *     {{ loading ? "Deleting…" : "Delete" }}
 *   </button>
 * </template>
 * ```
 *
 * @example Refresh a list after deletion
 * ```vue
 * <script setup lang="ts">
 * import { useList, useDelete } from "@arctics/flex-db-vue";
 *
 * const { data: ids, fetch } = useList({ namespace: "users" });
 * const { execute }          = useDelete({ namespace: "users" });
 *
 * async function handleDelete(key: string) {
 *   await execute({ key });
 *   fetch(); // reload the list
 * }
 * </script>
 * ```
 */
export function useDelete(
  options?: UseDeleteOptions,
): UseMutationState<DeleteArgs, DeleteResult> {
  const client    = useFlexDB();
  const namespace = options?.namespace;

  const data    = ref<DeleteResult | null>(null);
  const loading = ref(false);
  const error   = ref<Error | null>(null);

  async function execute(args: DeleteArgs): Promise<DeleteResult> {
    loading.value = true;
    error.value   = null;
    try {
      const result  = await client.delete(args.key, { namespace });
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
