// Configuração do Vitest, usado nos testes de interface do front-end (npm run test:interface)
// Os testes ficam em tests/, separados das telas em app/

import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Com --mode mostrar (npm run test:interface:mostrar), o navegador abre com janela
export default defineConfig(({ mode }) => ({
  resolve: {
    alias: {
      // Mesmo atalho do tsconfig.json para os tipos compartilhados
      '@shared': fileURLToPath(new URL('../shared', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // O navegador demora para abrir e cada teste espera a tela responder
    testTimeout: 30_000,
    hookTimeout: 120_000,
    // Um arquivo de teste por vez, para não abrir vários navegadores juntos
    fileParallelism: false,
    env: mode === 'mostrar' ? { MOSTRAR_NAVEGADOR: '1' } : {},
  },
}));
