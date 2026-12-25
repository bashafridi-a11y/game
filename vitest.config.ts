import { defineConfig } from 'vitest/config';

// Story chapters are played on maps of 480 tiles a side, and the machine that checks pull requests is slow: some tests need longer than the usual 5 seconds.
export default defineConfig({ test: { testTimeout: 60_000 } });
