import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// SWC is needed because Nest's dependency injection relies on decorator metadata.
const plugins = [
  swc.vite({
    module: { type: 'es6' },
    jsc: {
      target: 'es2023',
      parser: { syntax: 'typescript', decorators: true },
      transform: { legacyDecorator: true, decoratorMetadata: true },
    },
  }),
];

export default defineConfig({
  test: {
    projects: [
      { plugins, test: { name: 'unit', include: ['src/**/*.spec.ts'] } },
      {
        plugins,
        test: {
          name: 'e2e',
          include: ['test/**/*.e2e.spec.ts'],
          testTimeout: 15000,
          hookTimeout: 60000,
          maxWorkers: 4,
        },
      },
    ],
  },
});
