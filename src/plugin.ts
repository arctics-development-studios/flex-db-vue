/**
 * Vue plugin, provider component, and context composable for the FlexDB Vue SDK.
 *
 * **You only need three things from this module:**
 * - {@link FlexDBPlugin} — install once on your Vue app.
 * - {@link FlexDBProvider} — provide to a specific component subtree instead.
 * - {@link useFlexDB} — access the underlying client directly when composables
 *   are not enough.
 *
 * @module
 */

// ─────────────────────────────────────────────────────────────────────────────
//  FlexDB Vue SDK · Plugin & Provider
//  Distributes a shared FlexDBClient instance to every composable in the tree
//  via Vue's provide / inject mechanism.
//
//  App-level:     app.use(FlexDBPlugin, config)
//  Subtree-level: <FlexDBProvider :config="config"><slot /></FlexDBProvider>
//  Composable:    const client = useFlexDB()
// ─────────────────────────────────────────────────────────────────────────────

import {
  defineComponent,
  inject,
  provide,
  type App,
  type DefineComponent,
  type InjectionKey,
  type Plugin,
  type PropType,
} from "vue";

import { FlexDBClient } from "@arctics/flex-db-sdk";
import type { FlexDBClientOptions } from "@arctics/flex-db-sdk";

// ── Public type alias ──────────────────────────────────────────────────────

/**
 * Configuration object passed to {@link FlexDBPlugin} or {@link FlexDBProvider}.
 *
 * This is a public alias for `FlexDBClientOptions` from `@arctics/flex-db-sdk`.
 *
 * @example
 * ```ts
 * const config: FlexDBConfig = {
 *   apiKey:  import.meta.env.VITE_FLEXDB_KEY,
 *   baseUrl: "https://eu.flex.arctics.dev",
 *   namespace: "users",
 * };
 * ```
 */
export type FlexDBConfig = FlexDBClientOptions;

// ── Injection key ──────────────────────────────────────────────────────────

/**
 * Symbol used as the injection key for the shared {@link FlexDBClient}.
 *
 * @internal
 */
export const FLEXDB_CLIENT_KEY: InjectionKey<FlexDBClient> = Symbol("FlexDB");

// ── FlexDBPlugin ───────────────────────────────────────────────────────────

/**
 * Vue plugin that registers a shared {@link FlexDBClient} on the entire app.
 *
 * Install it **once** at the root of your application. Every FlexDB composable
 * in any component will share this single client instance.
 *
 * The client is created once at install-time with the provided `config`.
 * To change configuration at runtime, reinstall the plugin or use
 * {@link FlexDBProvider} for per-subtree configuration.
 *
 * @example `main.ts`
 * ```ts
 * import { createApp }    from "vue";
 * import { FlexDBPlugin } from "@arctics/flex-db-vue";
 * import App              from "./App.vue";
 *
 * createApp(App)
 *   .use(FlexDBPlugin, {
 *     apiKey:    import.meta.env.VITE_FLEXDB_KEY,
 *     baseUrl:   "https://eu.flex.arctics.dev",
 *     namespace: "users",
 *   })
 *   .mount("#app");
 * ```
 *
 * @example Disabling retries in development
 * ```ts
 * app.use(FlexDBPlugin, {
 *   apiKey:  import.meta.env.VITE_FLEXDB_KEY,
 *   baseUrl: "https://eu.flex.arctics.dev",
 *   retry:   import.meta.env.DEV ? false : { times: 3, delay: 10 },
 * });
 * ```
 */
export const FlexDBPlugin: Plugin<[FlexDBConfig]> = {
  install(app: App, config: FlexDBConfig) {
    const client = new FlexDBClient(config);
    app.provide(FLEXDB_CLIENT_KEY, client);
  },
};

// ── FlexDBProvider props type ──────────────────────────────────────────────

/**
 * Props accepted by {@link FlexDBProvider}.
 */
export interface FlexDBProviderProps {
  /**
   * Client configuration. See {@link FlexDBConfig} for all available options.
   *
   * The client is created once when the component mounts. Config changes are
   * **not** observed after mount — to change configuration, unmount and remount
   * the provider (e.g. with a `key` binding).
   *
   * ```vue
   * <!-- ✅ Stable — config is a module-scope constant or a computed -->
   * <FlexDBProvider :config="config">…</FlexDBProvider>
   *
   * <!-- ⚠️  Inline object — new reference on every parent render.
   *      Config is still only read once at mount, so function-wise this is safe,
   *      but it makes the intent unclear. Prefer a named variable. -->
   * <FlexDBProvider :config="{ apiKey, baseUrl }">…</FlexDBProvider>
   * ```
   */
  config: FlexDBConfig;
}

// ── FlexDBProvider component ───────────────────────────────────────────────

/**
 * Component that provides a scoped {@link FlexDBClient} to a specific
 * component subtree.
 *
 * Use this when you need a different client configuration for a particular
 * part of your app (e.g. a different namespace or API key). For app-wide
 * configuration, prefer {@link FlexDBPlugin} via `app.use()`.
 *
 * The provider overrides any client set by a parent `FlexDBPlugin` or
 * `FlexDBProvider` for its entire descendant subtree.
 *
 * @example Per-section namespace isolation
 * ```vue
 * <template>
 *   <FlexDBProvider :config="adminConfig">
 *     <!-- All useGet / useList / etc. here use adminConfig -->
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
 */
export const FlexDBProvider: DefineComponent<{ config: FlexDBConfig }> = defineComponent({
  name: "FlexDBProvider",

  props: {
    config: {
      type: Object as PropType<FlexDBConfig>,
      required: true,
    },
  },

  setup(props, { slots }) {
    const client = new FlexDBClient(props.config);
    provide(FLEXDB_CLIENT_KEY, client);
    return () => slots.default?.();
  },
});

// ── useFlexDB ──────────────────────────────────────────────────────────────

/**
 * Returns the shared {@link FlexDBClient} instance from the nearest
 * {@link FlexDBProvider} or the app-level {@link FlexDBPlugin}.
 *
 * **Must be called inside a component** that has a FlexDB client in its
 * provide chain — either via `app.use(FlexDBPlugin, …)` or an ancestor
 * `<FlexDBProvider>`. Throws a descriptive error if no client is found.
 *
 * You rarely need this directly — prefer the purpose-built composables such as
 * {@link useGet}, {@link useCreate}, {@link useList}, or {@link useSearch}.
 *
 * Use `useFlexDB` when you need **imperative** access — for example, chaining
 * multiple operations in a single event handler.
 *
 * @throws `Error` if called outside a component with FlexDB provided.
 *
 * @example Imperative multi-step operation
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
 */
export function useFlexDB(): FlexDBClient {
  const client = inject(FLEXDB_CLIENT_KEY);
  if (!client) {
    throw new Error(
      "[FlexDB] useFlexDB() must be called inside a component with FlexDB provided. " +
        'Add app.use(FlexDBPlugin, config) in main.ts, or wrap the component tree ' +
        "with <FlexDBProvider :config=\"config\">.",
    );
  }
  return client;
}
