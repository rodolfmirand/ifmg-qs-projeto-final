/**
 * Trabalho de Qualidade de Software — TESTES CAIXA PRETA AUTOMATIZADOS (Playwright)
 *
 * Os casos olham só a INTERFACE: entradas digitadas pelo usuário e saídas visíveis na tela.
 * Não leem o código, o banco ou a API. Técnicas usadas: particionamento em classes de
 * equivalência (válido/inválido) e análise de valor-limite (piso mínimo × faixa de área).
 *
 * Todos os dados são FICTÍCIOS (usuários @e2e.test e clientes inventados).
 */
import path from 'node:path';
import { test, expect, type Page } from '@playwright/test';

const ADMIN = { email: 'orc.admin.a@e2e.test', senha: process.env.ORC_E2E_PASSWORD ?? 'Ficticia@123' };
const CLIENTE_SEMEADO = 'Cliente Orçamento E2E (A)';

/** Captura de tela nomeada, para ir ao relatório (fora da pasta do reporter HTML, que é limpa). */
const print = (page: Page, nome: string) =>
  page.screenshot({ path: path.join(test.info().config.rootDir, '..', 'prints-qualidade', `${nome}.png`) });

async function login(page: Page, email: string, senha: string) {
  await page.goto('/login');
  // Dispensa o aviso de cookies (LGPD), que cobre parte da tela nos prints.
  const soEssenciais = page.getByRole('button', { name: 'Só essenciais' });
  if (await soEssenciais.isVisible({ timeout: 2_000 }).catch(() => false)) await soEssenciais.click();
  await page.getByLabel(/e-mail/i).fill(email);
  await page.getByLabel(/senha/i).fill(senha);
  await page.getByRole('button', { name: /entrar/i }).click();
}

async function loginValido(page: Page) {
  await login(page, ADMIN.email, ADMIN.senha);
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
}

/** Abre "Novo orçamento", escolhe o cliente e o tipo de material e preenche UMA linha. */
async function montarOrcamento(page: Page, linha: { unidades: string; largura: string; altura: string }) {
  await page.goto('/orcamentos/novo');
  await page.getByLabel('Cliente *').click();
  await page.getByPlaceholder('Nome, razão social ou contato…').fill(CLIENTE_SEMEADO);
  await page.getByRole('button', { name: /Cliente Orçamento E2E \(A\)/ }).click();

  await page.getByLabel('Tipo de material').click();
  await page.getByRole('option', { name: /^Adesivo Dia$/ }).click();

  await page.getByLabel('Item, linha 1').fill('Vitrine fictícia');
  await page.getByLabel('Unidades, linha 1').fill(linha.unidades);
  await page.getByLabel('Largura em metros, linha 1').fill(linha.largura);
  const calculou = page.waitForResponse(
    (r) => r.url().includes('/quotes/calculate') && r.request().method() === 'POST' && r.ok(),
  );
  await page.getByLabel('Altura em metros, linha 1').fill(linha.altura);
  await calculou;
}

const totalAoCliente = (page: Page) => page.locator('p.font-display').first();

test.describe('Autenticação (RF-001)', () => {
  test('CT-E01 — campos vazios: exibe as mensagens de obrigatoriedade e não envia', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: /entrar/i }).click();
    await expect(page.getByText(/informe seu e-mail/i)).toBeVisible();
    await expect(page.getByText(/informe sua senha/i)).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
    await print(page, 'CT-E01-login-campos-vazios');
  });

  test('CT-E02 — credencial inválida: exibe erro e permanece no login', async ({ page }) => {
    await login(page, `inexistente-${Date.now()}@exemplo.test`, 'SenhaErrada#1');
    await expect(page.getByText(/incorret|inválid|não foi possível/i)).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
    await page.waitForTimeout(500); // só para o print: espera a animação de entrada do aviso
    await print(page, 'CT-E02-login-invalido');
  });

  test('CT-E03 — credencial válida: entra no sistema e mostra a tela inicial', async ({ page }) => {
    await loginValido(page);
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    await expect(page).not.toHaveURL(/\/login/);
    await page.waitForLoadState('networkidle'); // só para o print sair sem os "skeletons"
    await print(page, 'CT-E03-login-valido');
  });
});

test.describe('Orçamento (RF-020, RF-021, RF-026)', () => {
  test.beforeEach(async ({ page }) => {
    await loginValido(page);
  });

  test('CT-E04 — área pequena (2 m²): o total respeita o piso mínimo (R$ 400,00)', async ({ page }) => {
    await montarOrcamento(page, { unidades: '1', largura: '1', altura: '2' });
    await expect(page.getByRole('cell', { name: '2,00', exact: true })).toBeVisible(); // área da linha
    await expect(totalAoCliente(page)).toHaveText(/R\$\s*400,00/);
    await print(page, 'CT-E04-orcamento-piso-minimo');
  });

  test('CT-E05 — área de 30 m²: o total usa o preço da faixa 3 (R$ 1.600,00)', async ({ page }) => {
    await montarOrcamento(page, { unidades: '1', largura: '6', altura: '5' });
    await expect(page.getByRole('cell', { name: '30,00', exact: true })).toBeVisible();
    await expect(totalAoCliente(page)).toHaveText(/R\$\s*1\.600,00/);
    await print(page, 'CT-E05-orcamento-faixa-3');
  });
});

test.describe('Clientes (RF-010)', () => {
  test.beforeEach(async ({ page }) => {
    await loginValido(page);
  });

  test('CT-E06 — cadastra um cliente fictício e o encontra na busca', async ({ page }) => {
    const nome = `Papelaria Fictícia ${Date.now()} LTDA`;
    await page.goto('/clientes');
    await expect(page.getByRole('heading', { name: 'Clientes' })).toBeVisible();

    await page.getByRole('button', { name: 'Novo cliente' }).click();
    await page.getByLabel('Razão social / nome *').fill(nome);
    await page.getByLabel('Contato (nome)').fill('Contato Fictício');
    await print(page, 'CT-E06a-cliente-formulario');
    await page.getByRole('button', { name: 'Cadastrar' }).click();
    await expect(page.getByText('Cliente cadastrado')).toBeVisible();

    await page.getByRole('button', { name: 'Fechar' }).click();
    await page.getByLabel('Buscar clientes').fill(nome);
    await expect(page.getByRole('cell', { name: new RegExp(nome) })).toBeVisible();
    // A busca FILTRA: o cliente semeado (que não casa com o termo) some da lista.
    await expect(page.getByRole('cell', { name: CLIENTE_SEMEADO })).toHaveCount(0);
    await expect(page.getByText('1–1 de 1 cliente')).toBeVisible();
    await print(page, 'CT-E06b-cliente-na-busca');
  });

  test('CT-E07 — busca sem resultado: mostra estado vazio com opção de cadastrar', async ({ page }) => {
    await page.goto('/clientes');
    await page.getByLabel('Buscar clientes').fill('zzz-nao-existe-zzz');
    await expect(page.getByText(/Nenhum cliente encontrado para/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cadastrar cliente' })).toBeVisible();
    await print(page, 'CT-E07-cliente-busca-vazia');
  });
});
