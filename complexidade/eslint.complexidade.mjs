// Trabalho de Qualidade de Software — mede a complexidade ciclomática (McCabe) de CADA função com
// a regra `complexity` do ESLint (limite 0 = relata todas). Uso, da raiz:
//   npx eslint -c tools/qualidade/eslint.complexidade.mjs packages/orcamento/src/area.ts packages/orcamento/src/repartir.ts
import tseslint from 'typescript-eslint';

export default [
  {
    files: ['**/*.ts'],
    languageOptions: { parser: tseslint.parser },
    rules: { complexity: ['warn', 0] },
  },
];
