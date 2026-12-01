import { defineConfig, devices } from '@playwright/test';

/**
 * Trabalho de Qualidade de Software — configuração do Playwright só para os testes caixa preta
 * do trabalho (`tests/qualidade/`). Independente da suíte do projeto: cada teste faz login pela
 * própria interface, sem sessão pré-gravada.
 *
 * Pré-requisitos: stack de pé (`node harness/scripts/stack-e2e.mjs up`) e seeds fictícios
 * (`seed-sprint-1.mjs` e `seed-sprint-2.mjs`).
 */
export default defineConfig({
  testDir: './tests/qualidade',
  testMatch: /\.spec\.ts$/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [
    ['list'],
    ['html', { outputFolder: 'relatorio-qualidade', open: 'never' }],
    ['json', { outputFile: 'relatorio-qualidade/resultados.json' }],
  ],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173',
    screenshot: 'on',
    trace: 'retain-on-failure',
    viewport: { width: 1440, height: 900 },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
});
