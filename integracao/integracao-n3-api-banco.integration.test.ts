/**
 * Trabalho de Qualidade de Software — TESTES DE INTEGRAÇÃO, NÍVEL 3 (Bottom-up, topo)
 *
 * Integra TODAS as camadas reais: rota HTTP (Express) → autenticação/permissão → service →
 * repositórios TypeORM → PostgreSQL real (Testcontainers) → ponte → motor.
 * O "driver" é o supertest; não há stubs. A asserção principal compara a resposta HTTP com o
 * motor (já validado nos níveis 1 e 2) aplicado aos MESMOS parâmetros lidos do banco.
 *
 * Dados FICTÍCIOS (empresa, usuários e cliente inventados).
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import type { Express } from 'express';
import type { DataSource } from 'typeorm';

let container: StartedPostgreSqlContainer;
let dataSource: DataSource;
let app: Express;

const SENHA = 'Ficticia@123';
let empresaId: string;
let tokenAdmin: string;
let tokenVendedorSemCusto: string;
let materialTypeId: string;

const corpoCalculo = (over: Record<string, unknown> = {}) => ({
  materialTypeId,
  items: [{ item: 'Vitrine fictícia', units: '2', width: '3.0000', height: '2.2000' }],
  team: {
    people: '2',
    dailies: '1',
    dailyRate: '0.00',
    meals: '1',
    km: '50.00',
    freelancers: '0',
    helpers: '0',
    subcontractedService: '0.00',
    payoutEntered: null,
  },
  extras: {
    removal: false,
    technicalVisit: true,
    holiday: false,
    scaffold: false,
    art: false,
    apr: false,
    tst: false,
    ptaCost: '0.00',
    ptaDailies: '0',
  },
  commercial: { discountPercent: '5.0000', sellerCommissionPercent: '3.0000' },
  ...over,
});

const calcularViaApi = (token: string, body: Record<string, unknown>) =>
  request(app).post('/quotes/calculate').set('Authorization', `Bearer ${token}`).send(body);

beforeAll(async () => {
  container = await new PostgreSqlContainer('postgres:16-alpine')
    .withDatabase('qs_ficticio')
    .withUsername('qs')
    .withPassword('qs')
    .start();

  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = container.getConnectionUri();
  process.env.WORKER_MODE = 'disabled';
  process.env.STARTUP_SEED_ENABLED = 'true';
  process.env.STARTUP_ADMIN_EMAIL = '';
  process.env.STORAGE_PROVIDER = 'disabled';
  process.env.FEATURE_RATE_LIMIT_GLOBAL = 'false';
  process.env.CORS_ALLOWED_ORIGINS = 'http://localhost:5173';
  process.env.JWT_SECRET = 'segredo-jwt-ficticio-com-pelo-menos-32-caracteres';
  process.env.REFRESH_TOKEN_SECRET = 'segredo-refresh-ficticio-com-pelo-menos-32-chars';
  process.env.MFA_SECRET_KEY = 'segredo-mfa-ficticio-com-pelo-menos-32-caracteres';

  const { initializeApplication } = await import('../../../../bootstrap/initialize-application');
  const { getDataSource } = await import('../../../../database/data-source');
  app = await initializeApplication();
  dataSource = await getDataSource();

  const { ApplicationUser } = await import('../../../../entities/ApplicationUser');
  const { Company } = await import('../../../../entities/Company');
  const { Role } = await import('../../../../entities/Role');
  const { UserCompanyRole } = await import('../../../../entities/UserCompanyRole');
  const { Permission } = await import('../../../../entities/Permission');
  const { RolePermission } = await import('../../../../entities/RolePermission');
  const { SYSTEM_ROLES } = await import('../../../../constants/roles');
  const { ensureDefaultPricingParameters } =
    await import('../../../../services/pricing/ensure-default-pricing');

  const empresa = await dataSource
    .getRepository(Company)
    .save({ name: 'Comunicação Visual Exemplo Ltda', isEnabled: true });
  empresaId = empresa.id;
  await ensureDefaultPricingParameters(empresaId);

  const [mt] = await dataSource.query(
    `SELECT id FROM service_material_types WHERE company_id = $1 AND name = 'Adesivo Dia' LIMIT 1`,
    [empresaId],
  );
  materialTypeId = mt.id;

  const roleRepo = dataSource.getRepository(Role);
  const permissionRepo = dataSource.getRepository(Permission);
  const rpRepo = dataSource.getRepository(RolePermission);
  const orgAdmin = await roleRepo.findOneOrFail({ where: { name: SYSTEM_ROLES.orgAdmin } });
  const orgMember = await roleRepo.findOneOrFail({ where: { name: SYSTEM_ROLES.orgMember } });

  const chaves = ['orcamentos:ler', 'orcamentos:criar', 'orcamentos:editar', 'orcamentos:ver_custo'];
  const idPorChave = new Map<string, string>();
  for (const key of chaves) {
    const [resource, action] = key.split(':');
    const p =
      (await permissionRepo.findOne({ where: { key } })) ??
      (await permissionRepo.save({ key, resource, action, description: key, isSystem: true }));
    idPorChave.set(key, p.id);
  }
  const conceder = async (roleId: string, keys: string[]) => {
    for (const key of keys) {
      const permissionId = idPorChave.get(key)!;
      if (!(await rpRepo.findOne({ where: { roleId, permissionId } }))) {
        await rpRepo.save({ roleId, permissionId, effect: 'allow' });
      }
    }
  };
  await conceder(orgAdmin.id, chaves);
  await conceder(orgMember.id, ['orcamentos:ler', 'orcamentos:criar', 'orcamentos:editar']);

  const hash = await bcrypt.hash(SENHA, 10);
  const criarUsuario = async (email: string, roleId: string) => {
    const u = await dataSource.getRepository(ApplicationUser).save(
      dataSource.getRepository(ApplicationUser).create({
        email,
        name: 'Usuário',
        lastName: 'Fictício',
        passwordHash: hash,
        emailIsConfirmed: true,
        isEnabled: true,
        isDisabled: false,
        roles: [] as never,
        companyId: empresaId,
        managementSelectedId: empresaId,
      }),
    );
    await dataSource.getRepository(UserCompanyRole).save({ userId: u.id, companyId: empresaId, roleId });
    return u;
  };
  await criarUsuario('admin@exemplo.test', orgAdmin.id);
  const vendedor = await criarUsuario('vendedor@exemplo.test', orgMember.id);
  await dataSource.query(
    `INSERT INTO user_permission_overrides (user_id, company_id, permission_id, effect)
     SELECT $1, $2, p.id, 'deny' FROM permissions p WHERE p.key = 'orcamentos:ver_custo'`,
    [vendedor.id, empresaId],
  );

  const login = async (email: string) => {
    const res = await request(app).post('/auth/login').send({ email, password: SENHA });
    expect(res.status).toBe(200);
    return res.body.object.accessToken as string;
  };
  tokenAdmin = await login('admin@exemplo.test');
  tokenVendedorSemCusto = await login('vendedor@exemplo.test');
}, 180_000);

afterAll(async () => {
  if (dataSource?.isInitialized) await dataSource.destroy();
  await container?.stop();
});

describe('CT-I04 — POST /quotes/calculate = motor aplicado aos parâmetros do banco (RF-026, RN-002)', () => {
  it('a resposta HTTP bate centavo a centavo com o motor sobre o snapshot gravado', async () => {
    const res = await calcularViaApi(tokenAdmin, corpoCalculo());
    expect(res.status).toBe(200);

    // Reconstrói, a partir do banco, o mesmo snapshot que o service usa:
    const { PricingParameterSet } = await import('../../../../entities/PricingParameterSet');
    const { PriceTableEntry } = await import('../../../../entities/PriceTableEntry');
    const { IsNull } = await import('typeorm');
    const { parametrosFromSnapshot, entradaFromInput, calcular } = await import(
      '../../quotes.calculation'
    );
    const set = await dataSource.getRepository(PricingParameterSet).findOneOrFail({
      where: { companyId: empresaId, isCurrent: true, disabledAt: IsNull() },
    });
    const entries = await dataSource
      .getRepository(PriceTableEntry)
      .find({ where: { parameterSetId: set.id }, relations: { materialType: true } });

    const esperado = calcular(
      entradaFromInput(corpoCalculo() as never, 'Adesivo Dia', [], set.saleDivisor, '0'),
      parametrosFromSnapshot(set, entries),
    );

    const obtido = res.body.object;
    expect(obtido.totalArea).toBe(esperado.totalArea);
    expect(obtido.areaTier).toBe(esperado.areaTier);
    expect(obtido.totalCharged).toBe(esperado.totalCharged);
    expect(obtido.totalCost).toBe(esperado.totalCost);
    expect(obtido.profit).toBe(esperado.profit);
    expect(obtido.marginRate).toBe(esperado.marginRate);
  });

  it('o cálculo é só uma prévia: não grava orçamento no banco (RN-031)', async () => {
    const contar = async () =>
      ((await dataSource.query(`SELECT COUNT(*)::int AS n FROM quotes`)) as { n: number }[])[0]!.n;
    const antes = await contar();
    expect((await calcularViaApi(tokenAdmin, corpoCalculo())).status).toBe(200);
    expect(await contar()).toBe(antes);
  });
});

describe('CT-I05 — permissão atravessa todas as camadas (RF-001, RF-043)', () => {
  it('vendedor SEM ver_custo recebe o preço, mas não custo/lucro/margem', async () => {
    const res = await calcularViaApi(tokenVendedorSemCusto, corpoCalculo());
    expect(res.status).toBe(200);
    expect(res.body.object).toHaveProperty('totalCharged');
    expect(res.body.object).not.toHaveProperty('totalCost');
    expect(res.body.object).not.toHaveProperty('profit');
    expect(res.body.object).not.toHaveProperty('marginRate');
  });

  it('sem token → 401', async () => {
    const res = await request(app).post('/quotes/calculate').send(corpoCalculo());
    expect(res.status).toBe(401);
  });
});

describe('CT-I06 — entrada inválida é recusada sem erro 500', () => {
  it('orçamento sem nenhuma linha de material → 4xx de validação', async () => {
    const res = await calcularViaApi(tokenAdmin, corpoCalculo({ items: [] }));
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
  });

  it('tipo de material de outra empresa / inexistente → 404', async () => {
    const res = await calcularViaApi(
      tokenAdmin,
      corpoCalculo({ materialTypeId: '00000000-0000-4000-8000-000000000000' }),
    );
    expect(res.status).toBe(404);
  });
});
