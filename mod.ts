/**
 * # FlexDB Vue SDK
 *
 * Vue composables and a plugin/provider for **FlexDB** — a high-performance
 * distributed key-value store with automatic storage tiering. Built as a thin
 * Vue 3 layer over `@arctics/flex-db-sdk`. Install the plugin once, then read
 * and mutate data from any component with a single composable call.
 *
 * ## Installation
 *
 * ```jsonc
 * // deno.json
 * {
 *   "imports": {
 *     "@arctics/flex-db-vue": "jsr:@arctics/flex-db-vue@^2.6.0",
 *     "vue":                  "npm:vue@^3.4.0"
 *   }
 * }
 * ```
 *
 * ## Setup — register the plugin in `main.ts`
 *
 * ```ts
 * import { createApp }    from "vue";
 * import { FlexDBPlugin } from "@arctics/flex-db-vue";
 * import App              from "./App.vue";
 *
 * createApp(App)
 *   .use(FlexDBPlugin, {
 *     apiKey:    import.meta.env.VITE_FLEXDB_KEY,
 *     baseUrl:   "https://eu.flex.arctics.dev",
 *     namespace: "users", // optional default namespace
 *   })
 *   .mount("#app");
 * ```
 *
 * Every FlexDB composable in the entire app shares this one client instance.
 *
 * ## Reading data — `useGet`
 *
 * ```vue
 * <script setup lang="ts">
 * import { useGet } from "@arctics/flex-db-vue";
 *
 * interface User { name: string; age: number; }
 *
 * const props = defineProps<{ userId: string }>();
 * const { data, loading, error } = useGet<User>(() => props.userId);
 * </script>
 *
 * <template>
 *   <div v-if="loading">Loading…</div>
 *   <div v-else-if="error">Error: {{ error.message }}</div>
 *   <div v-else>{{ data?.name }}</div>
 * </template>
 * ```
 *
 * ## Creating data — `useCreate`
 *
 * ```vue
 * <script setup lang="ts">
 * import { useCreate } from "@arctics/flex-db-vue";
 *
 * const { execute, loading } = useCreate({ namespace: "users" });
 *
 * async function handleSubmit(form: UserForm) {
 *   const { key } = await execute({
 *     value: { name: form.name, age: form.age },
 *     sp:    { age: form.age, role: form.role },
 *   });
 *   console.log("Saved as:", key);
 * }
 * </script>
 * ```
 *
 * ## Paginated lists — `useList` / `useListHydrated`
 *
 * ```vue
 * <script setup lang="ts">
 * import { useList } from "@arctics/flex-db-vue";
 *
 * const { data, hasMore, fetchMore, loading } = useList({ limit: 20 });
 * </script>
 *
 * <template>
 *   <ul><li v-for="id in data" :key="id">{{ id }}</li></ul>
 *   <button v-if="hasMore" :disabled="loading" @click="fetchMore">Load more</button>
 * </template>
 * ```
 *
 * ## Reactive search — `useSearch`
 *
 * ```vue
 * <script setup lang="ts">
 * import { ref, computed } from "vue";
 * import { useSearch }     from "@arctics/flex-db-vue";
 *
 * const minPrice = ref(0);
 *
 * // Pass a computed so the search re-runs when minPrice changes
 * const filters = computed(() => ({
 *   price:    { gte: minPrice.value },
 *   category: { eq: "electronics" },
 * }));
 *
 * const { data, hasMore, fetchMore } = useSearch(filters, { namespace: "products" });
 * </script>
 *
 * <template>
 *   <input v-model.number="minPrice" type="number" />
 *   <ul><li v-for="id in data" :key="id">{{ id }}</li></ul>
 *   <button v-if="hasMore" @click="fetchMore">Load more</button>
 * </template>
 * ```
 *
 * ## Error handling
 *
 * ```ts
 * import { FlexDBError, FlexDBNetworkError } from "@arctics/flex-db-vue";
 *
 * const { error } = useGet("some-key");
 *
 * watchEffect(() => {
 *   if (error.value instanceof FlexDBError) {
 *     if (error.value.code === "ERR_NOT_FOUND") console.error("Not found");
 *   } else if (error.value instanceof FlexDBNetworkError) {
 *     console.error("Network error:", error.value.cause);
 *   }
 * });
 * ```
 *
 * ## Subtree scoping — `FlexDBProvider`
 *
 * When part of your app needs a different namespace or API key, wrap that
 * subtree in `<FlexDBProvider>` instead of (or in addition to) the plugin:
 *
 * ```vue
 * <template>
 *   <FlexDBProvider :config="adminConfig">
 *     <AdminPanel />
 *   </FlexDBProvider>
 * </template>
 *
 * <script setup>
 * import { FlexDBProvider } from "@arctics/flex-db-vue";
 *
 * const adminConfig = {
 *   apiKey:    import.meta.env.VITE_FLEXDB_ADMIN_KEY,
 *   baseUrl:   "https://eu.flex.arctics.dev",
 *   namespace: "admin",
 * };
 * </script>
 * ```
 *
 * ## Escape hatch — direct client access
 *
 * ```vue
 * <script setup>
 * import { useFlexDB } from "@arctics/flex-db-vue";
 *
 * const client = useFlexDB();
 *
 * async function handleTransfer(fromKey: string, toKey: string) {
 *   const { data } = await client.get(fromKey, { namespace: "items" });
 *   await client.set(toKey, data, { namespace: "items" });
 *   await client.delete(fromKey, { namespace: "items" });
 * }
 * </script>
 * ```
 *
 * @module
 */

// ─────────────────────────────────────────────────────────────────────────────
//  FlexDB Vue SDK · Public API
//  Import everything you need from this one file.
// ─────────────────────────────────────────────────────────────────────────────

// ── Plugin, Provider & context ─────────────────────────────────────────────
export { FlexDBPlugin, FlexDBProvider, useFlexDB } from "./src/plugin.ts";
export type { FlexDBConfig, FlexDBProviderProps }  from "./src/plugin.ts";

// ── Composables ────────────────────────────────────────────────────────────
export { useHealth }                         from "./src/composables/useHealth.ts";
export { useGet }                            from "./src/composables/useGet.ts";
export { useCreate }                         from "./src/composables/useCreate.ts";
export { useSet }                            from "./src/composables/useSet.ts";
export { useDelete }                         from "./src/composables/useDelete.ts";
export { useList, useListHydrated }          from "./src/composables/useList.ts";
export { useSearch, useSearchHydrated }      from "./src/composables/useSearch.ts";
export { useBulkCreate }                     from "./src/composables/useBulkCreate.ts";
export { useBulkSet }                        from "./src/composables/useBulkSet.ts";
export { useBulkDelete }                     from "./src/composables/useBulkDelete.ts";

// ── Base SDK client (escape hatch) ─────────────────────────────────────────
// Re-exported from @arctics/flex-db-sdk for direct use when composables are not enough.
export { FlexDBClient, NamespacedClient, createClient } from "@arctics/flex-db-sdk";

// ── Types ──────────────────────────────────────────────────────────────────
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

  // Bulk operation items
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

  // Vue composable state shapes
  HookState,
  UseGetState,
  UseMutationState,
  PaginatedState,
} from "./src/core/types.ts";

// ── Composable option and arg types ────────────────────────────────────────
export type { UseHealthState }                               from "./src/composables/useHealth.ts";
export type { UseGetOptions }                                from "./src/composables/useGet.ts";
export type { UseCreateOptions, CreateArgs }                 from "./src/composables/useCreate.ts";
export type { UseSetOptions, SetArgs }                       from "./src/composables/useSet.ts";
export type { UseDeleteOptions, DeleteArgs }                 from "./src/composables/useDelete.ts";
export type { UseListOptions, UseListHydratedOptions }       from "./src/composables/useList.ts";
export type { UseSearchOptions, UseSearchHydratedOptions }   from "./src/composables/useSearch.ts";
export type { UseBulkCreateOptions, BulkCreateArgs }         from "./src/composables/useBulkCreate.ts";
export type { UseBulkSetOptions, BulkSetArgs }               from "./src/composables/useBulkSet.ts";
export type { UseBulkDeleteOptions, BulkDeleteArgs }         from "./src/composables/useBulkDelete.ts";

// ── Errors ─────────────────────────────────────────────────────────────────
// Re-exported from @arctics/flex-db-sdk — one authoritative source.
export { FlexDBError, FlexDBNetworkError } from "@arctics/flex-db-sdk";
