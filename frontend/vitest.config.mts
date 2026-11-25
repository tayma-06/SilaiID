import {defineConfig} from 'vitest/config';
export default defineConfig({test:{environment:'jsdom',include:['tests/**/*.test.tsx'],testTimeout:360000,hookTimeout:30000,fileParallelism:false}});
