import { defineConfig } from 'vitest/config';

// Balance reports: `npx vitest run -c tools/balance/vitest.config.ts`. Not part of `npm test`.
export default defineConfig({ test: { include: ['tools/balance/*.sim.ts'], root: '.', testTimeout: 600_000, reporters: ['default'] } });
