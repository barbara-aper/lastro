# Progresso

> Diário de sessões, do mais recente para o mais antigo. Ao fim de cada sessão: o que foi feito,
> como foi verificado e qual é o próximo passo. O estado de cada feature fica em
> [`../feature_list.json`](../feature_list.json).

## 01/dez/2026 — Etapa 4+5 (reputação, `finalizeCase` e integração)

**Feito**
- Hub: `finalizeCase` na ordem `canFinalize` → `finalize` → `_applyReputation` → `settleStake`.
- Hub: `_applyReputation` (autor e contestante), `_applyReviewersReputation` (painel, só quem votou conta, D14) e `_changeReputation`.
- `test/FactCheckHub.finalize.ts` (17 testes) com o ClaimCase real (D20): os quatro desfechos, caução dividida com resto e saques, painel incompleto, revisor que não votou, agências revogadas no meio do caso, recredenciamento preservando reputação 80 e reputação negativa.

**Verificação:** `./init.sh` verde com 111 testes. Bytecode implantado: Hub 16.450 bytes, ClaimCase 8.994 bytes (limite 24.576).

**Próximo passo:** confirmação da dupla para o marco "ClaimCase congelado" (F19) e Etapa 6 (deploy).

## 01/dez/2026 — Etapa 2+3 (paginação, `submitClaim` e URL canônica)

**Feito**
- Hub: `agenciesCount`, `casesCount`, `listAgencies` e `listCases`, as duas listas usando o mesmo `_page` interno.
- Hub: `submitClaim` cria um `ClaimCase` por alegação com `new`, grava `caseOf` e `_cases` e emite `ClaimSubmitted`.
- `shared/canonical-url.js` (D13, D21) com tipos em `canonical-url.d.ts`; complementos das regras registrados em D25.
- Testes novos: `test/FactCheckHub.claims.ts` (23) e `test/canonical-url.ts` (10).

**Verificação:** `./init.sh` verde com 94 testes. Bytecode implantado: Hub 14.246 bytes, ClaimCase 8.994 bytes (limite 24.576).

**Próximo passo:** Etapa 4+5 (reputação, `finalizeCase` e integração com o ClaimCase real).

## 01/dez/2026 — Etapa C (ajustes no ClaimCase) e estrutura de documentação

**Feito**
- ClaimCase: `onlyAccreditedAgency` em `publishVerdict` e `castVote` (D10); regra de `canFinalize` movida para `_canFinalize()` interna (D11).
- `test/ClaimCase.ts` traduzido para o português (D15), com dois testes novos: autor descredenciado não publica e revisor descredenciado não vota. O autor passa a começar credenciado no mock, como no fluxo real.
- Documentação reorganizada: `docs/guia-do-projeto.md` (substitui o PDF), `docs/decisoes.md`, `docs/plano.md`, este arquivo, `feature_list.json` e `init.sh`. Especificação e PDF movidos para `docs/referencias/`; texto da Entrega 1 transcrito.

**Verificação:** `npx hardhat test` com 61 testes passando; `npx tsc --noEmit` sem erros.

**Próximo passo:** marco "ClaimCase congelado" (confirmação da dupla) e Etapa 2+3.

## 30/nov/2026 — Merge com a branch `person-B`

**Feito:** ClaimCase completo da Pessoa B mesclado em `raphael` (28 testes). Revisão do código contra os cabeçalhos e o planejamento: sem bugs; a decisão D10 ainda não estava aplicada; a pasta `types/` tinha sido commitada.

**Verificação:** 59 testes passando.

## 30/nov/2026 — Etapa 1 (administração do Hub)

**Feito:** modifiers `onlyOwner`, `onlyAccredited`, `caseExists`; construtor e `setConfig` com `_validateConfig`; `transferOwnership`; `accreditAgency` (reputação inicial só no primeiro credenciamento); `revokeAgency`; `isAccredited`; `getAgency`.

**Verificação:** 29 testes novos em `test/FactCheckHub.admin.ts`.

## 30/nov/2026 — Etapa 0 (ambiente)

**Feito:** otimizador ligado e solc 0.8.28 em todos os perfis; bloco `dependencies` acidental removido; `npm test` aponta para `hardhat test`; script de exemplo `send-op-tx.ts` e rede `hardhatOp` removidos; `.gitignore` cobre as saídas do Hardhat; teste de tamanho de bytecode.

**Verificação:** compilação ok; 2 testes de bytecode passando.
