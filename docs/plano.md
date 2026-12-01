# Plano de trabalho

> O que falta até a entrega, em etapas. O detalhe verificável de cada item está em
> [`../feature_list.json`](../feature_list.json) (campo `etapa`); o histórico das sessões em
> [`progresso.md`](progresso.md).

**Prazos:** Entrega 2 (contrato na Sepolia + dApp via http + código no GitHub + vídeo dos testes) até
**03/dez/2026, 17h**. Entrega 3 (apresentação de 4–5 min com perguntas técnicas sobre o código)
entre 03 e 10/dez.

## Como cada etapa anda

1. A etapa é revisada (escopo, decisões pendentes, testes previstos) e só começa com o ok do responsável.
2. Implementação seguindo os cabeçalhos dos contratos e as decisões de [`decisoes.md`](decisoes.md).
3. `./init.sh` passando (build, typecheck e todos os testes).
4. `feature_list.json` atualizado (`"passes": true` só com teste passando) e sessão registrada em `progresso.md`.
5. Commit feito por um humano, com a lista de arquivos e a mensagem sugeridas ao fim da etapa.
6. Explicação da etapa para a defesa técnica (decisões, trechos importantes, perguntas prováveis).

## Etapas

| Etapa | Conteúdo | Depende de | Precisa de humano | Situação |
|---|---|---|---|---|
| 0 | Ambiente: otimizador, solc único, limpeza do `package.json`, teste de bytecode | — | — | ✅ pronta |
| 1 | Hub: modifiers, construtor, `setConfig`, `transferOwnership`, `accreditAgency`, `revokeAgency`, `isAccredited`, `getAgency` | 0 | — | ✅ pronta |
| B | ClaimCase completo com testes (Pessoa B) | — | — | ✅ pronta |
| C | Ajustes no ClaimCase: D10 (revogação), D11 (`_canFinalize`), testes traduzidos (D15) | B | — | ✅ pronta |
| 🏁 | **Marco: ClaimCase congelado** (não muda mais até o deploy) | C | confirmação da dupla | ⏳ |
| 2+3 | Hub: `agenciesCount`, `listAgencies`, `casesCount`, `listCases` (paginação); `submitClaim` (factory); `shared/canonical-url.js` (D13, D21, D25) | 1 | — | ✅ pronta |
| 4+5 | Hub: `_changeReputation`, `_applyReputation` (D14), `finalizeCase`; integração com o ClaimCase real: todos os desfechos, saque, agência revogada no meio do caso, reputação preservada no recredenciamento (D20) | 2+3 | — | ⏳ próxima |
| 6 | Deploy no molde boilerplate (D18): `scripts/deploy.ts` (grava ABI e endereço no front), script de credenciamento das agências; deploy local; deploy na Sepolia com a configuração da demo (D17) | 4+5 e marco | RPC e chave no keystore; 3 endereços com ETH de Sepolia; ok para o deploy | ⏳ |
| 7 | dApp em `frontend/` (D22): carteira, consulta por URL com linha do tempo, feed e ranking ao vivo, alertas de contestação e de convocação, contagem regressiva, ações do caso com fluxo guiado do autor (D12), painel do dono, export ClaimReview | 6 (endereço final); pode começar contra nó local | testar com MetaMask | ⏳ |
| 8 | Fechamento: README (arquitetura, decisões, limitações, endereços, como rodar), hospedagem (D23), checklist da entrega, PR `raphael → main` | 7 | ativar hospedagem; abrir a PR | ⏳ |
| 🏁 | **Marcos de entrega:** vídeo dos testes, envio do Forms até 03/dez 17h, agendamento e apresentação (D24) | 8 | dupla | ⏳ |

## Ritmo sugerido

| Data | Etapas |
|---|---|
| 01/dez | C, 2+3, 4+5 (só contratos e testes) |
| 02/dez | 6 e 7 |
| 03/dez (manhã) | 8, folga para correções e marcos de entrega |

## O que fica com os humanos

Commits, push e PR; obter ETH de Sepolia nas faucets; guardar RPC e chave no keystore do Hardhat
(`npx hardhat keystore set SEPOLIA_RPC_URL` e `npx hardhat keystore set SEPOLIA_PRIVATE_KEY`);
assinar transações na MetaMask; ativar a hospedagem no GitHub; vídeo, Forms e apresentação.
