/**
 * Trabalho de Qualidade de Software — TESTES DE INTEGRAÇÃO, NÍVEL 2 (Bottom-up)
 *
 * Integra a PONTE da API (`quotes.calculation.ts`: entidade/DTO → tipos do motor) com o MOTOR
 * REAL (`@base-sdd/orcamento`), já validado isoladamente pelos testes de unidade (nível 1).
 * Nenhum stub: os módulos de baixo são os de produção. O que este nível exercita é a interface
 * entre eles — nomes de campo, conversão de tipos e valores ausentes.
 *
 * Dados FICTÍCIOS.
 */
import { describe, it, expect } from 'vitest';
import { calcularOrcamento, servicoSubcontratadoDosLocais } from '@base-sdd/orcamento';
import type { PricingParameterSet } from '../../../../entities/PricingParameterSet';
import type { PriceTableEntry } from '../../../../entities/PriceTableEntry';
import type { ServiceMaterialType } from '../../../../entities/ServiceMaterialType';
import { calcular, entradaFromInput, parametrosFromSnapshot } from '../../quotes.calculation';
import type { CalculateQuoteInput } from '../../quotes.types';

/** "Linha do banco" fictícia de `pricing_parameter_sets` (só os campos que a ponte lê). */
const parameterSet = {
  areaTierBounds: ['8.00', '20.00', '35.00', '60.00'],
  saleDivisor: '0.750000',
  payoutDivisor: '0.500000',
  taxRate: '0.100000',
  adminRate: '0.050000',
  commissionChargeRate: '0.200000',
  removalFactor: '0.300000',
  holidayFactor: '0.250000',
  minMarginRate: '0.200000',
  ownInstallerDailyCost: '200.00',
  freelanceDailyCost: '240.00',
  freelanceDailyPrice: '300.00',
  helperDailyCost: '120.00',
  helperDailyPrice: '160.00',
  kmCostPerKm: '1.00',
  kmPricePerKm: '2.00',
  mealPrice: '30.00',
  documentationCost: '50.00',
  nightSurcharge: '0.00',
  technicalVisitPrice: '200.00',
  technicalVisitTravelFee: '20.00',
  scaffoldDailyPrice: '300.00',
  artPrice: '500.00',
  aprPrice: '400.00',
  tstPrice: '600.00',
  producerSurchargeFactor: '0.500000',
  quoteValidityDays: 10,
  areaPerInstaller: '15.00',
} as unknown as PricingParameterSet;

type Entrada = PriceTableEntry & { materialType?: ServiceMaterialType | null };

const priceTableEntries: Entrada[] = [
  {
    tier1: '50.00',
    tier2: '45.00',
    tier3: '40.00',
    tier4: '35.00',
    tier5: '30.00',
    minimumCharge: '300.00',
    materialType: { name: 'Adesivo Teste', isNight: false, isHeight: false },
  },
  // Entrada órfã (tipo de material desabilitado/sem relação): a ponte deve descartá-la.
  {
    tier1: '1.00',
    tier2: '1.00',
    tier3: '1.00',
    tier4: '1.00',
    tier5: '1.00',
    minimumCharge: '1.00',
    materialType: null,
  },
] as unknown as Entrada[];

const inputFicticio = (): Pick<CalculateQuoteInput, 'items' | 'team' | 'extras' | 'commercial'> =>
  ({
    items: [{ item: 'Fachada fictícia', units: '1', width: '6.0000', height: '5.0000' }],
    team: {
      people: '0',
      dailies: '0',
      dailyRate: '0.00',
      meals: '0',
      km: '0.00',
      freelancers: '0',
      helpers: '0',
      subcontractedService: '0.00',
      // payoutEntered AUSENTE de propósito (o validador da API aceita a chave ausente)
    },
    extras: {
      removal: false,
      technicalVisit: false,
      holiday: false,
      scaffold: false,
      art: false,
      apr: false,
      tst: false,
      ptaCost: '0.00',
      ptaDailies: '0',
    },
    commercial: { discountPercent: '0', sellerCommissionPercent: '0' },
  }) as unknown as Pick<CalculateQuoteInput, 'items' | 'team' | 'extras' | 'commercial'>;

describe('CT-I01 — ponte de parâmetros (entidade → motor) integrada ao motor', () => {
  it('converte o snapshot do banco e o motor calcula com ele (30 m², faixa 3)', () => {
    const parametros = parametrosFromSnapshot(parameterSet, priceTableEntries);

    // A entrada órfã não chega ao motor:
    expect(parametros.priceTable).toHaveLength(1);
    expect(parametros.priceTable[0]?.tiers).toEqual(['50.00', '45.00', '40.00', '35.00', '30.00']);

    const entrada = entradaFromInput(inputFicticio(), 'Adesivo Teste', [], '0.750000', '0');
    const r = calcular(entrada, parametros);

    expect(r.areaTier).toBe(3);
    expect(r.totalCharged).toBe('1600.00'); // 30 × 40,00 ÷ 0,75
  });
});

describe('CT-I02 — ponte de entrada (DTO → motor): repasse ausente não quebra o cálculo', () => {
  it('payoutEntered ausente vira null e o repasse é inferido (regressão do erro 500 de big.js)', () => {
    const parametros = parametrosFromSnapshot(parameterSet, priceTableEntries);
    const entrada = entradaFromInput(inputFicticio(), 'Adesivo Teste', [], '0.750000', '0');

    expect(entrada.team.payoutEntered).toBeNull();
    const r = calcular(entrada, parametros);
    expect(r.payout.source).toBe('inferido');
    expect(r.payout.inCost).toBe(false);
    // Repasse sugerido = base (1200,00) × divisor de repasse 0,50
    expect(r.payout.suggested).toBe('600.00');
  });

  it('itens por unidade resolvidos entram no preço e no custo', () => {
    const parametros = parametrosFromSnapshot(parameterSet, priceTableEntries);
    const entrada = entradaFromInput(
      inputFicticio(),
      'Adesivo Teste',
      [{ unitMaterialId: 'x', name: 'Placa fictícia', units: '4', unitPrice: '40.00', unitCost: '10.00' }],
      '0.750000',
      '0',
    );
    const r = calcular(entrada, parametros);
    // (1200 + 4 × 40) ÷ 0,75 = 1813,33
    expect(r.totalCharged).toBe('1813.33');
    expect(r.memory).toBeDefined();
  });
});

describe('CT-I03 — subcontratado por local integrado ao motor (RF-023)', () => {
  it('a soma dos locais substitui o digitado e o motor cobra por ela', () => {
    const parametros = parametrosFromSnapshot(parameterSet, priceTableEntries);
    const input = inputFicticio();
    const subcontratado = servicoSubcontratadoDosLocais(input.team.subcontractedService, [
      '120.00',
      '80.00',
    ]);
    const entrada = entradaFromInput(
      { ...input, team: { ...input.team, subcontractedService: subcontratado } },
      'Adesivo Teste',
      [],
      '0.750000',
      '0',
    );
    const r = calcularOrcamento(entrada, parametros);
    // (1200 + 200) ÷ 0,75 = 1866,67
    expect(r.totalCharged).toBe('1866.67');
  });
});
