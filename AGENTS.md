# RWA Parity — Project Agent Rules

## CoinGecko TypeScript SDK — AI Prompt Rules

### Install
```bash
npm install @coingecko/coingecko-typescript
```

### Client Setup
```typescript
import Coingecko from '@coingecko/coingecko-typescript';

const client = new Coingecko({
  proAPIKey: process.env['COINGECKO_PRO_API_KEY'],
  environment: 'pro',
  maxRetries: 2,
});
```

* Load API keys from environment variables (`COINGECKO_PRO_API_KEY`). NEVER hardcode or expose in client components (`NEXT_PUBLIC_*`).
* Initialize one reusable server-side client instance (e.g., `src/lib/coingecko.ts`).

### Finding Methods
Methods map to endpoint paths using camelCase, but names are **not always predictable** — path parameters like `{address}` may become part of the method name (e.g., `getAddress()`, `getAddresses()`, `getNetwork()`, `getID()`).

**Before using any SDK method, you MUST verify the exact method name.** Do not guess.
1. Check the reference page first (`https://docs.coingecko.com/reference/{operationId}.md`) or search via `coingecko-docs` MCP.
2. Full method list: `https://docs.coingecko.com/docs/sdk-typescript-methods.md`.

### Error Handling
Catch specific SDK exceptions — never use bare `catch (e)` without checking the type:
```typescript
import Coingecko from '@coingecko/coingecko-typescript';

try {
  const response = await client.simple.price.get({ vs_currencies: 'usd', ids: 'bitcoin' });
} catch (err) {
  if (err instanceof Coingecko.RateLimitError) {
    // Back off — 429 received
  } else if (err instanceof Coingecko.NotFoundError) {
    // Invalid coin ID or endpoint
  } else if (err instanceof Coingecko.APIError) {
    console.error(err.status, err.headers);
  } else {
    throw err;
  }
}
```

### Rules
* ALWAYS use `@coingecko/coingecko-typescript` for CoinGecko API calls. Never use raw `fetch`/`axios` for CoinGecko endpoints.
* Rely on the SDK's built-in retry (`maxRetries`). Never write manual retry loops.
* Use SDK types for params and responses.
* Always include CoinGecko API attribution wherever CoinGecko data is displayed (per https://brand.coingecko.com/resources/attribution-guide).
* NEVER commit `.env.local` or any real API keys.
