/**
 * Vue composable for creating new FlexDB items with server-generated keys.
 *
 * @module
 */

// ─────────────────────────────────────────────────────────────────────────────
//  FlexDB Vue SDK · useCreate
//  Mutation composable for creating items with server-generated NanoID keys.
//  Delegates to FlexDBClient.create() from @arctics/flex-db-sdk.
// ─────────────────────────────────────────────────────────────────────────────

import { ref, readonly } from "vue";

import { useFlexDB } from "../plugin.ts";
import type { SearchParams, CreateResult, UseMutationState } from "../core/types.ts";

// ── Options & Args ─────────────────────────────────────────────────────────

/**
 * Options for {@link useCreate}.
 */
export interface UseCreateOptions {
  /**
   * Namespace override for this composable.
   * Falls back to the namespace set via {@link FlexDBPlugin} or {@link FlexDBProvider}.
   */
  namespace?: string;
}

/**
 * Arguments passed to the `execute` function returned by {@link useCreate}.
 */
export interface CreateArgs {
  /**
   * The data to store. Any JSON-serialisable value.
   *
   * @example
   * ```ts
   * value: { name: "Alice", age: 30 }
   * ```
   */
  value: unknown;
  /**
   * Fields to index as searchable properties (`sp`).
   * These power all {@link useSearch} / {@link useSearchHydrated} queries.
   * Only listed fields are queryable — values must be `string`, `number`, or `boolean`.
   *
   * @example
   * ```ts
   * sp: { age: 30, role: "admin" }
   * ```
   */
  sp?: SearchParams;
}

// ── Composable ─────────────────────────────────────────────────────────────

/**
 * Mutation composable for creating a new item with a **server-generated**
 * NanoID key.
 *
 * Returns an `execute` function you call in response to a user action. All
 * state — `data`, `loading`, `error` — updates reactively so your template
 * re-renders with the result automatically.
 *
 * `execute` returns {@link CreateResult} with the server-generated `key`.
 * Store it — it is the only way to retrieve or delete this item later.
 *
 * @param options - Optional namespace override. See {@link UseCreateOptions}.
 * @returns {@link UseMutationState} with `execute`, `reset`, and reactive `data`,
 *          `loading`, and `error`.
 *
 * @example Basic form with status feedback
 * ```vue
 * <script setup lang="ts">
 * import { useCreate } from "@arctics/flex-db-vue";
 *
 * const { execute, loading, data, error } = useCreate({ namespace: "users" });
 *
 * async function handleSubmit(form: UserForm) {
 *   const { key } = await execute({
 *     value: { name: form.name, age: form.age },
 *     sp:    { age: form.age, role: form.role },
 *   });
 *   console.log("Created with key:", key);
 * }
 * </script>
 *
 * <template>
 *   <p v-if="error">{{ error.message }}</p>
 *   <p v-if="data">Saved! Key: {{ data.key }}</p>
 *   <button :disabled="loading" @click="handleSubmit(form)">
 *     {{ loading ? "Saving…" : "Save" }}
 *   </button>
 * </template>
 * ```
 */
export function useCreate(
  options?: UseCreateOptions,
): UseMutationState<CreateArgs, CreateResult> {
  const client    = useFlexDB();
  const namespace = options?.namespace;

  const data    = ref<CreateResult | null>(null);
  const loading = ref(false);
  const error   = ref<Error | null>(null);

  async function execute(args: CreateArgs): Promise<CreateResult> {
    loading.value = true;
    error.value   = null;
    try {
      const result  = await client.create(args.value, { namespace, sp: args.sp });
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
