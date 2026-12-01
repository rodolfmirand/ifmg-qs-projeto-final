# Qualidade de Software — Projeto Final 2026

Testes do módulo de orçamentos de um sistema web desenvolvido no estágio.

- **Aluno:** Rodolfo Oliveira Miranda (matrícula 0101539)
- **Curso:** Sistemas de Informação — IFMG, Campus Ouro Branco
- **Professor:** Angelo Magno de Jesus

> **Este repositório contém somente os testes.** O código do sistema é privado e não pode ser compartilhado. Por isso os testes **não rodam sozinhos**: eles importam módulos do sistema. Todos os dados e preços usados são fictícios.

## Arquivos

| Pasta | Arquivo | Conteúdo | Casos |
|---|---|---|---|
| `unidade/` | `unidade.test.ts` | Motor de cálculo (Vitest) | CT-U01 a CT-U10 |
| `unidade/` | `parametros-ficticios.ts` | Tabela de preços inventada usada nos testes | — |
| `integracao/` | `integracao-n2-ponte-motor.test.ts` | Ponte da API + motor, Bottom-up | CT-I01 a CT-I03 |
| `integracao/` | `integracao-n3-api-banco.integration.test.ts` | API HTTP + PostgreSQL (supertest, Testcontainers) | CT-I04 a CT-I06 |
| `caixa-preta/` | `caixa-preta.spec.ts` | Interface web (Playwright) | CT-E01 a CT-E07 |
| `caixa-preta/` | `playwright.qualidade.config.ts` | Configuração do Playwright | — |
| `complexidade/` | `eslint.complexidade.mjs` | Conferência da complexidade ciclomática | — |

## Resultados (execução de 01/12/2026)

| Suíte | Casos | Verificações | Aprovadas |
|---|---|---|---|
| Unidade | 10 | 30 | 30 |
| Integração | 6 | 10 | 10 |
| Caixa preta | 7 | 7 | 7 |
| **Total** | **23** | **47** | **47** |

## Métricas

- **Cobertura no escopo testado:** 97,2% das linhas e 91,5% dos ramos (pacote inteiro do motor: 60,7% das linhas).
- **Densidade de defeitos:** 3,25 por KLOC no histórico do módulo; nenhum defeito novo de produto nestes testes.
- **Complexidade ciclomática (McCabe):** V(G) = 4 e V(G) = 8 nos dois métodos analisados.

A documentação completa, com requisitos, casos de teste e grafos, está no relatório em PDF.
