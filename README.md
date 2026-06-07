# @arctics/flex-db-vue

Vue 3 composables and plugin for [FlexDB](https://arctics.dev) — a high-performance key-value Database-as-an-API with automatic storage tiering. Built as a thin, fully-typed Vue layer over [`@arctics/flex-db-sdk`](https://jsr.io/@arctics/flex-db-sdk).

- **Zero boilerplate** — install the plugin once, use composables anywhere.
- **Fully reactive** — all state is `readonly` Vue refs; templates bind directly.
- **Request lifecycle management** — in-flight requests cancelled on unmount automatically.
- **`MaybeRefOrGetter` inputs** — pass plain values, `ref`s, or `computed` getters to any option.
- **Write-buffer aware** — documents the ~60s lag before writes appear in `list`/`search`.
- **TypeScript-first** — all composables are fully typed with generics.

---

## Installation

```jsonc
// deno.json
{
  "imports": {
    "@arctics/flex-db-vue": "jsr:@arctics/flex-db-vue@^2.6.0",
    "vue":                  "npm:vue@^3.4.0"
  }
}
```

---

## Quick start

### 1. Register the plugin

```ts
// main.ts
import { createApp }    from "vue";
import { FlexDBPlugin } from "@arctics/flex-db-vue";
import App              from "./App.vue";

createApp(App)
  .use(FlexDBPlugin, {
    apiKey:    import.meta.env.VITE_FLEXDB_KEY,
    baseUrl:   "https://eu.flex.arctics.dev",
    namespace: "users", // optional default namespace
  })
  .mount("#app");
```

Every FlexDB composable in the app shares this single client instance.

### 2. Use composables in any component

```vue
<script setup lang="ts">
import { useGet } from "@arctics/flex-db-vue";

interface User { name: string; age: number; }

const { data, loading, error } = useGet<User>("user-123");
</script>

<template>
  <div v-if="loading">Loading…</div>
  <div v-else-if="error">Error: {{ error.message }}</div>
  <div v-else>{{ data?.name }}</div>
</template>
```

---

## API reference

### Plugin & Provider

| Export            | Description                                               |
|-------------------|-----------------------------------------------------------|
| `FlexDBPlugin`    | Vue plugin — `app.use(FlexDBPlugin, config)`              |
| `FlexDBProvider`  | Component for per-subtree client configuration            |
| `useFlexDB()`     | Returns the shared `FlexDBClient` (imperative escape hatch) |

### Composables

| Composable              | Description                                                         |
|-------------------------|---------------------------------------------------------------------|
| `useHealth()`           | Ping the service; returns `data`, `loading`, `error`, `refetch`    |
| `useGet(key, options)`  | Fetch one item; re-fetches when `key` or `namespace` changes       |
| `useCreate(options)`    | Create with server-generated key; returns `execute`, `reset`       |
| `useSet(options)`       | Upsert at a caller-supplied key; returns `execute`, `reset`        |
| `useDelete(options)`    | Permanently remove an item; returns `execute`, `reset`             |
| `useList(options)`      | Paginated key list with `fetch` / `fetchMore` / `hasMore`          |
| `useListHydrated(opts)` | Paginated list returning full `{ key, data }` objects (max 50/pg)  |
| `useSearch(filters, options)` | Reactive filtered search by `sp` fields; paginated            |
| `useSearchHydrated(filters, opts)` | Same as `useSearch` but returns full objects (max 50/pg) |
| `useBulkCreate(options)` | Create up to 100 items at once; server-generated keys             |
| `useBulkSet(options)`   | Upsert up to 100 items at once; caller-supplied keys               |
| `useBulkDelete(options)` | Delete up to 100 items at once; idempotent                        |

---

## Composable patterns

### Reactive key with `useGet`

All options accept a plain value, a `Ref`, or a getter `() => T`:

```vue
<script setup lang="ts">
import { useGet } from "@arctics/flex-db-vue";

const props = defineProps<{ userId: string }>();

// Getter form — re-fetches whenever props.userId changes
const { data, loading, error, refetch } = useGet<User>(
  () => props.userId,
  { namespace: "users" },
);
</script>
```

### Deferred fetch with `enabled`

```ts
const isModalOpen = ref(false);
const { data } = useGet(itemId, { enabled: isModalOpen });
// No fetch until isModalOpen.value becomes true
```

### Reactive search with `computed` filters

The `filters` argument to `useSearch` / `useSearchHydrated` is watched by
reference. Pass a `computed` or getter so the search re-runs when values change:

```vue
<script setup lang="ts">
import { ref, computed } from "vue";
import { useSearch }     from "@arctics/flex-db-vue";

const minPrice = ref(0);

// ✅ Reactive — search reruns when minPrice changes
const filters = computed(() => ({
  price:    { gte: minPrice.value },
  category: { eq: "electronics" },
}));

const { data, loading, hasMore, fetchMore } = useSearch(filters, {
  namespace: "products",
  limit:     20,
});
</script>

<template>
  <input v-model.number="minPrice" type="number" placeholder="Min price" />
  <ul><li v-for="id in data" :key="id">{{ id }}</li></ul>
  <button v-if="hasMore" :disabled="loading" @click="fetchMore">Load more</button>
</template>
```

### Infinite scroll list

```vue
<script setup lang="ts">
import { useList } from "@arctics/flex-db-vue";

const { data, loading, error, hasMore, fetchMore } = useList({
  namespace: "articles",
  limit:     10,
});
</script>

<template>
  <article v-for="id in data" :key="id">{{ id }}</article>
  <div v-if="loading">Loading…</div>
  <p v-if="error">{{ error.message }}</p>
  <button v-if="hasMore" :disabled="loading" @click="fetchMore">Load more</button>
</template>
```

### Full-object hydration with `useListHydrated`

```vue
<script setup lang="ts">
import { useListHydrated } from "@arctics/flex-db-vue";

interface User { name: string; avatarUrl: string; }

// Returns { key: string; data: User }[] per page (max 50 items)
const { data, hasMore, fetchMore } = useListHydrated<User>({
  namespace: "users",
  limit:     20,
});
</script>

<template>
  <UserCard
    v-for="{ key, data: user } in data"
    :key="key"
    :user="user"
  />
  <button v-if="hasMore" @click="fetchMore">Load more</button>
</template>
```

### Create with server-generated key

```vue
<script setup lang="ts">
import { useCreate } from "@arctics/flex-db-vue";

const { execute, loading, data, error, reset } = useCreate({ namespace: "posts" });

async function publish(title: string, body: string) {
  const { key } = await execute({
    value: { title, body, createdAt: Date.now() },
    sp:    { createdAt: Date.now() },
  });
  console.log("Published as:", key);
}
</script>
```

### Upsert at a known key

```vue
<script setup lang="ts">
import { useSet } from "@arctics/flex-db-vue";

const { execute, loading } = useSet({ namespace: "users" });

async function save(userId: string, name: string, age: number) {
  await execute({ key: userId, value: { name, age }, sp: { age } });
}
</script>
```

### Delete an item

```vue
<script setup lang="ts">
import { useDelete, useList } from "@arctics/flex-db-vue";

const { data: ids, fetch } = useList({ namespace: "users" });
const { execute: del }     = useDelete({ namespace: "users" });

async function remove(key: string) {
  await del({ key });
  fetch(); // reload the list
}
</script>
```

### Bulk operations

```ts
// Create multiple with server-generated keys
const { execute: bulkCreate } = useBulkCreate({ namespace: "products" });
const { items } = await bulkCreate({
  items: [
    { data: { title: "Widget" }, sp: { category: "hardware" } },
    { data: { title: "Gizmo" },  sp: { category: "hardware" } },
  ],
});
const keys = items.filter(i => i.ok).map(i => i.id!);

// Upsert multiple at known keys
const { execute: bulkSet } = useBulkSet({ namespace: "users" });
await bulkSet({
  items: users.map(u => ({ key: u.id, data: u, sp: { role: u.role } })),
});

// Delete multiple
const { execute: bulkDel } = useBulkDelete({ namespace: "users" });
await bulkDel({ keys: ["key-1", "key-2"] });
```

---

## Subtree scoping with `FlexDBProvider`

When part of your app needs a different namespace or API key, wrap that subtree
in `<FlexDBProvider>`. It overrides the plugin's client for its entire descendant
tree:

```vue
<template>
  <!-- App-wide default: uses plugin config (namespace "users") -->
  <UserList />

  <!-- This subtree uses a different key + namespace -->
  <FlexDBProvider :config="adminConfig">
    <AdminPanel />
  </FlexDBProvider>
</template>

<script setup>
import { FlexDBProvider } from "@arctics/flex-db-vue";

const adminConfig = {
  apiKey:    import.meta.env.VITE_FLEXDB_ADMIN_KEY,
  baseUrl:   "https://eu.flex.arctics.dev",
  namespace: "admin",
};
</script>
```

---

## Direct client access

When composables are not enough, use `useFlexDB()` to access the raw client:

```vue
<script setup lang="ts">
import { useFlexDB } from "@arctics/flex-db-vue";

const client = useFlexDB();

async function transfer(fromKey: string, toKey: string) {
  const { data } = await client.get(fromKey, { namespace: "items" });
  await client.set(toKey, data, { namespace: "items" });
  await client.delete(fromKey, { namespace: "items" });
}
</script>
```

---

## Error handling

All composable `error` refs contain `FlexDBError`, `FlexDBNetworkError`, or a
plain `Error`. Branch on `FlexDBError.code` (not `.message`) for stable logic:

```ts
import { watchEffect }                          from "vue";
import { useGet, FlexDBError, FlexDBNetworkError } from "@arctics/flex-db-vue";

const { error } = useGet("some-key", { namespace: "users" });

watchEffect(() => {
  if (!error.value) return;

  if (error.value instanceof FlexDBError) {
    switch (error.value.code) {
      case "ERR_NOT_FOUND":         console.error("Object not found"); break;
      case "ERR_UNAUTHORIZED":      console.error("Invalid or expired token"); break;
      case "ERR_RATE_LIMIT_SECOND": console.error("Per-second rate limit hit"); break;
      case "ERR_RATE_LIMIT_MONTH":  console.error("Monthly limit exhausted"); break;
    }
  } else if (error.value instanceof FlexDBNetworkError) {
    console.error("Network error:", error.value.cause);
  }
});
```

### Error codes reference

| Code                       | HTTP | When                                                   |
|----------------------------|------|--------------------------------------------------------|
| `ERR_MISSING_AUTH`         | 401  | No `Authorization` header                             |
| `ERR_UNAUTHORIZED`         | 401  | Token invalid, expired, or revoked                    |
| `ERR_PERMISSION_DENIED`    | 403  | Token lacks required permission bit                   |
| `ERR_NOT_FOUND`            | 404  | Object does not exist at any tier                     |
| `ERR_MISSING_FILTER`       | 400  | `useSearch` called with empty `filters`               |
| `ERR_INVALID_KEY`          | 400  | Key fails nanoid format constraint                    |
| `ERR_RATE_LIMIT_SECOND`    | 429  | Per-second RPS cap exceeded                           |
| `ERR_RATE_LIMIT_MONTH`     | 429  | Monthly budget exhausted                              |
| `ERR_REQUEST_TOO_LARGE`    | 413  | Single object exceeds `cold_max_size`                 |
| `ERR_BULK_TOO_LARGE`       | 413  | Bulk request item count exceeds the operation's limit |
| `ERR_UNPROCESSABLE_ENTITY` | 422  | Request body not valid JSON or wrong shape            |
| `ERR_INTERNAL`             | 500  | Unexpected server error                               |

---

## Known behaviour: write-buffer lag

Writes (`useCreate`, `useSet`, bulk operations) land in the cache tier
immediately and are readable via `useGet` right away. However, they are only
committed to permanent storage every ~60 seconds.

**Impact:**
- `useGet` → **immediate** (reads from cache)
- `useDelete` → **immediate** (deregisters from write-buffer)
- `useList`, `useSearch` → **up to ~60s lag** for newly written items

This is intentional FlexDB server behaviour, not a SDK limitation.

---

## License

Apache-2.0 © [Arctics](https://arctics.dev)
