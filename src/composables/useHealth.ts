/**
 * Vue composable for checking FlexDB service liveness.
 *
 * @module
 */

// ─────────────────────────────────────────────────────────────────────────────
//  FlexDB Vue SDK · useHealth
//  Pings the service once on mount. No authentication required.
//  Delegates to FlexDBClient.health() from @arctics/flex-db-sdk.
// ─────────────────────────────────────────────────────────────────────────────

import { ref, readonly, onMounted, onUnmounted } from "vue";

import { useFlexDB } from "../plugin.ts";
import type { HealthResult, HookState } from "../core/types.ts";

// ── Types ──────────────────────────────────────────────────────────────────

/**
 * State returned by {@link useHealth}.
 *
 * Extends {@link HookState} with a `refetch` function for on-demand re-pings
 * or periodic polling.
 */
export interface UseHealthState extends HookState<HealthResult> {
  /**
   * Manually re-pings the FlexDB service.
   * Call this after a network error recovers, or inside a polling interval.
   */
  refetch(): void;
}

// ── Composable ─────────────────────────────────────────────────────────────

/**
 * Pings the FlexDB service and tracks its liveness as reactive state.
 *
 * - **Auto-runs once on mount** — no arguments required.
 * - **No authentication needed** — safe to call before a user is signed in.
 * - `data.value.status` is `"ok"` when the service is healthy.
 * - `error.value` is set when the service is unreachable or returns an error.
 * - Call `refetch()` to re-ping on demand (e.g. after recovering from offline).
 *
 * @returns {@link UseHealthState} with reactive `data`, `loading`, `error`, and `refetch`.
 *
 * @example Connection status badge
 * ```vue
 * <script setup>
 * import { useHealth } from "@arctics/flex-db-vue";
 *
 * const { data, loading, error } = useHealth();
 * </script>
 *
 * <template>
 *   <span v-if="loading">Checking…</span>
 *   <span v-else-if="error" style="color: red">⚠ Offline</span>
 *   <span v-else style="color: green">✓ {{ data?.status }}</span>
 * </template>
 * ```
 *
 * @example Periodic polling every 30 seconds
 * ```vue
 * <script setup>
 * import { onMounted, onUnmounted } from "vue";
 * import { useHealth }              from "@arctics/flex-db-vue";
 *
 * const { data, error, refetch } = useHealth();
 *
 * let timer: ReturnType<typeof setInterval>;
 * onMounted(() =>  { timer = setInterval(refetch, 30_000); });
 * onUnmounted(() => clearInterval(timer));
 * </script>
 * ```
 */
export function useHealth(): UseHealthState {
  const client = useFlexDB();

  const data    = ref<HealthResult | null>(null);
  const loading = ref(false);
  const error   = ref<Error | null>(null);

  let mounted = false;

  function refetch(): void {
    loading.value = true;
    error.value   = null;

    client.health().then(
      (result) => {
        if (!mounted) return;
        data.value    = result;
        loading.value = false;
      },
      (err: unknown) => {
        if (!mounted) return;
        error.value   = err as Error;
        loading.value = false;
      },
    );
  }

  onMounted(() => {
    mounted = true;
    refetch();
  });

  onUnmounted(() => {
    mounted = false;
  });

  return {
    data:    readonly(data),
    loading: readonly(loading),
    error:   readonly(error),
    refetch,
  };
}
