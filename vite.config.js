import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: { host: true, port: 5173 },
  build: {
    chunkSizeWarningLimit: 1500, // Phaser 하나가 약 1.4MB
    rollupOptions: { output: { manualChunks: { phaser: ['phaser'] } } }, // 게임 코드가 바뀌어도 Phaser는 다시 받지 않는다
  },
  test: { include: ['tests/**/*.test.js'] },
});
