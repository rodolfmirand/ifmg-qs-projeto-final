/**
 * Trabalho de Qualidade de Software — TESTES DE UNIDADE (CT-U01 .. CT-U08)
 *
 * Unidade sob teste: o motor de orçamento `@base-sdd/orcamento` (funções puras, sem banco/rede).
 * Todos os dados são FICTÍCIOS — nenhum valor de cliente real é usado.
 */
import { describe, it, expect } from 'vitest';
import { areaLinha, areaTotal, faixa } from '../../area';
import { repartirRepassePorLocal } from '../../repartir';
import { servicoSubcontratadoDosLocais } from '../../subcontratado';
import { calcularOrcamento } from '../../calcular';
import { DivisorVendaZeroError, TipoMaterialSemPrecoError } from '../../erros';
import type { EntradaOrcamento } from '../../tipos';
import { parametrosFicticios } from './parametros-ficticios';

const LIMITES_FAIXA = ['8.00', '20.00', '35.00', '60.00'];

/** Entrada mínima fictícia: 1 linha de material, equipe zerada, sem adicionais e sem comissão. */
function entradaFicticia(over: Partial<EntradaOrcamento> = {}): EntradaOrcamento {
  return {
    materialTypeName: 'Adesivo Dia',
    items: [{ units: '1', width: '1.0000', height: '2.0000' }],
    unitItems: [],
    team: {
      people: '0',
      dailies: '0',
      dailyRate: '0.00',
      meals: '0',
      km: '0.00',
      freelancers: '0',
      helpers: '0',
      subcontractedService: '0.00',
      payoutEntered: null,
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
    commercial: {
      discountPercent: '0',
      sellerCommissionPercent: '0',
      producerCommissionPercent: '0',
      saleDivisor: '0.750000',
    },
    ...over,
  };
}

describe('CT-U01 — areaLinha/areaTotal (RF-021)', () => {
  it('calcula a área da linha como unidades × largura × altura, com 4 casas', () => {
    expect(areaLinha({ units: '2', width: '3.0000', height: '2.2000' })).toBe('13.2000');
  });

  it('soma a área de N linhas', () => {
    const total = areaTotal([
      { units: '2', width: '3.0000', height: '2.2000' }, // 13,2
      { units: '1', width: '1.5000', height: '0.5000' }, // 0,75
    ]);
    expect(total).toBe('13.9500');
  });

  it('lista vazia tem área zero', () => {
    expect(areaTotal([])).toBe('0.0000');
  });
});

describe('CT-U02 — faixa de área (RF-021/RF-026) — análise de valor-limite', () => {
  it.each([
    ['0.0000', 1],
    ['8.0000', 1], // exatamente no limite superior da faixa 1
    ['8.0001', 2], // logo acima do limite
    ['20.0000', 2],
    ['35.0000', 3],
    ['60.0000', 4],
    ['60.0001', 5], // acima do último limite
    ['999.0000', 5],
  ])('área %s m² → faixa %i', (area, esperada) => {
    expect(faixa(area, LIMITES_FAIXA)).toBe(esperada);
  });

  // Caminhos básicos do grafo de McCabe que os valores acima não percorrem:
  it('caminho C1 — sem limites configurados: o laço não executa e a faixa é 1', () => {
    expect(faixa('5.0000', [])).toBe(1);
  });

  it('caminho C4 — limite indefinido (posição vazia) é pulado e o laço continua', () => {
    expect(faixa('20.0000', [undefined, '30.00'] as unknown as string[])).toBe(2);
  });
});

describe('CT-U03 — repartirRepassePorLocal (RF-040)', () => {
  it('reparte proporcional à área e a soma das partes é exatamente o total', () => {
    const partes = repartirRepassePorLocal('1000.00', ['30', '10']);
    expect(partes).toEqual(['750.00', '250.00']);
  });

  it('distribui o centavo que sobra pelo maior resto, sem perder nem criar dinheiro', () => {
    const partes = repartirRepassePorLocal('100.00', ['1', '1', '1']);
    expect(partes).toEqual(['33.33', '33.33', '33.34']);
    const soma = partes.reduce((s, p) => s + Math.round(Number(p) * 100), 0);
    expect(soma).toBe(10000);
  });

  it('sem área em nenhum local, divide em partes iguais', () => {
    expect(repartirRepassePorLocal('90.00', ['0', '0', '0'])).toEqual(['30.00', '30.00', '30.00']);
  });

  it('casos de borda: nenhum local → []; um local → o total', () => {
    expect(repartirRepassePorLocal('500.00', [])).toEqual([]);
    expect(repartirRepassePorLocal('500', ['12'])).toEqual(['500.00']);
  });
});

describe('CT-U04 — servicoSubcontratadoDosLocais (RF-023)', () => {
  it('nenhum local informado → mantém o valor digitado no orçamento', () => {
    expect(servicoSubcontratadoDosLocais('350.00', [null, undefined, '  '])).toBe('350.00');
  });

  it('algum local informado → soma dos locais (ignora os vazios)', () => {
    expect(servicoSubcontratadoDosLocais('350.00', ['100.10', null, '200.05'])).toBe('300.15');
  });
});

describe('CT-U05 — piso mínimo de cobrança (RF-026)', () => {
  it('área pequena: aplica o mínimo do tipo de material e divide pelo divisor de venda', () => {
    // 2 m² × R$ 50,00 = R$ 100,00 < mínimo R$ 300,00 → base 300 ÷ 0,75 = 400,00
    const r = calcularOrcamento(entradaFicticia(), parametrosFicticios);
    expect(r.totalArea).toBe('2.0000');
    expect(r.areaTier).toBe(1);
    expect(r.minimumApplied).toBe(true);
    expect(r.totalCharged).toBe('400.00');
  });

  it('área grande: não aplica o mínimo e usa o preço da faixa', () => {
    // 30 m² → faixa 3 (R$ 40,00) → 1200 ÷ 0,75 = 1600,00
    const r = calcularOrcamento(
      entradaFicticia({ items: [{ units: '1', width: '6.0000', height: '5.0000' }] }),
      parametrosFicticios,
    );
    expect(r.areaTier).toBe(3);
    expect(r.minimumApplied).toBe(false);
    expect(r.totalCharged).toBe('1600.00');
  });
});

describe('CT-U06 — entradas inválidas são rejeitadas pelo motor (RF-026)', () => {
  it('tipo de material sem preço → TipoMaterialSemPrecoError', () => {
    expect(() =>
      calcularOrcamento(entradaFicticia({ materialTypeName: 'Lona Inexistente' }), parametrosFicticios),
    ).toThrow(TipoMaterialSemPrecoError);
  });

  it('divisor de venda zero → DivisorVendaZeroError (evita divisão por zero)', () => {
    const e = entradaFicticia();
    expect(() =>
      calcularOrcamento({ ...e, commercial: { ...e.commercial, saleDivisor: '0' } }, parametrosFicticios),
    ).toThrow(DivisorVendaZeroError);
  });
});

describe('CT-U07 — desconto e comissão do vendedor (RF-025)', () => {
  it('aplica desconto de 10% e comissão de 5% com encargo de 20%', () => {
    // total geral 400,00 → com desconto 360,00 → comissão 18,00 × 1,20 = 21,60 → 381,60
    const e = entradaFicticia();
    const r = calcularOrcamento(
      {
        ...e,
        commercial: { ...e.commercial, discountPercent: '10', sellerCommissionPercent: '5' },
      },
      parametrosFicticios,
    );
    expect(r.totalCharged).toBe('381.60');
    expect(r.totalBeforeDiscount).toBe('424.00');
    expect(r.discountAmount).toBe('42.40');
  });
});

describe('CT-U09 — adicionais marcáveis (RF-024)', () => {
  it('remoção, feriado, VT, ART, APR, TST e andaime somam ao preço', () => {
    // 30 m² × 40,00 = 1200 | remoção 1200×0,3 = 360 | feriado (1200+360)×0,25 = 390
    // VT 200 + ART 500 + APR 400 + TST 600 + andaime 300 → soma 3950 ÷ 0,75 = 5266,67
    const e = entradaFicticia({ items: [{ units: '1', width: '6.0000', height: '5.0000' }] });
    const r = calcularOrcamento(
      {
        ...e,
        extras: {
          ...e.extras,
          removal: true,
          holiday: true,
          technicalVisit: true,
          art: true,
          apr: true,
          tst: true,
          scaffold: true,
        },
      },
      parametrosFicticios,
    );
    expect(r.totalCharged).toBe('5266.67');
  });
});

describe('CT-U10 — origem do repasse ao instalador (RF-040)', () => {
  const comRepasse = (payoutEntered: string | null, subcontractedService = '300.00') => {
    const e = entradaFicticia();
    return calcularOrcamento(
      { ...e, team: { ...e.team, payoutEntered, subcontractedService } },
      parametrosFicticios,
    );
  };

  it('sem valor digitado → inferido (fora do custo)', () => {
    expect(comRepasse(null).payout).toMatchObject({ source: 'inferido', inCost: false });
  });

  it('igual ao subcontratado → declarado; diferente → sobrescrito (ambos entram no custo)', () => {
    expect(comRepasse('300.00').payout).toMatchObject({ source: 'declarado', inCost: true });
    expect(comRepasse('250.00').payout).toMatchObject({ source: 'sobrescrito', effective: '250.00' });
  });

  it('repartir valor negativo (estorno) mantém o sinal em todas as partes', () => {
    expect(repartirRepassePorLocal('-100.00', ['1', '1'])).toEqual(['-50.00', '-50.00']);
  });
});

describe('CT-U08 — sinalização de margem abaixo do piso (RF-042)', () => {
  it('sem equipe própria a margem fica acima do piso de 20%', () => {
    const r = calcularOrcamento(entradaFicticia(), parametrosFicticios);
    // custo = imposto 40,00 + administrativo 20,00 + documentação 50,00 = 110,00
    expect(r.totalCost).toBe('110.00');
    expect(r.profit).toBe('290.00');
    expect(r.belowMinimumMargin).toBe(false);
  });

  it('2 instaladores × 5 diárias tornam a margem negativa → sinalizada', () => {
    const e = entradaFicticia();
    const r = calcularOrcamento({ ...e, team: { ...e.team, people: '2', dailies: '5' } }, parametrosFicticios);
    expect(Number(r.marginRate)).toBeLessThan(0);
    expect(r.belowMinimumMargin).toBe(true);
  });
});
