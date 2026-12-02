# Progresso

> Diário de sessões, do mais recente para o mais antigo. Ao fim de cada sessão: o que foi feito,
> como foi verificado e qual é o próximo passo. O estado de cada feature fica em
> [`../feature_list.json`](../feature_list.json).

## 02/dez/2026 — Etapa V, triagem das observações da validação (C12)

**Feito**
- Avaliadas as cinco observações registradas pela Pessoa B em C12 do roteiro, com o acordo da
  Pessoa A, pelo critério de risco para o congelamento do ClaimCase e para o prazo de 03/dez.
- Entram na Etapa 7 (só front, sem tocar contratos): F40 (endereços completos e copiáveis das
  agências), F41 (validação de endereço e erros traduzidos) e F42 (ações com prazo encerrado
  desabilitadas e explicadas, D31).
- Ficam de fora: variação de reputação por alegação (D30, melhoria futura) e `contentHash` em
  `Withdrawn`/`ReputationUpdated` (D29, eventos não mudam).
- Encontrado na triagem: o formulário Contestar continua visível no estado `Published` depois da
  janela de contestação, porque o estado só muda na finalização. É um caminho plausível para o
  `ContestationWindowClosed` relatado (não confirmado); F42 cobre esse caso.

**Verificação:** `feature_list.json` validado como JSON; nenhum contrato nem código do front foi
alterado. F19 e F39 continuam pendentes da dupla.

**Próximo passo:** concluir o roteiro (F39) e confirmar o congelamento (F19); depois Etapa 6.

## 02/dez/2026 — Etapa V, acompanhamento da validação manual

**Feito**
- Pessoa B executou parte da bancada e esclareceu que finalizar o caso C1 pela conta #1 é válido:
  `finalizeCase` é permissionless; a conta #6 serve para demonstrar que uma conta sem papel também
  consegue finalizar.
- Registradas em C12 as observações da validação individual: facilitar a obtenção/cópia dos
  endereços públicos das agências, tornar erros mais explicativos e avaliar a exibição da variação
  de reputação por alegação. São sugestões para decisão da dupla, não mudanças de escopo já
  aprovadas.
- Conferidas as declarações de eventos do ClaimCase: seis eventos do ciclo de vida têm
  `contentHash indexed`; `Withdrawn` indexa a conta e não contém esse hash. A documentação foi
  esclarecida para refletir essa exceção.
- Registrada para decisão da dupla a observação de que “Entrar no painel” e “Votar” permanecem
  visíveis após o prazo de revisão. A sugestão de ocultar essas ações foi retirada do front; a
  experiência desejada (ocultar, desabilitar com explicação ou manter) ainda precisa ser combinada.
- Investigada a ocorrência de `ContestationWindowClosed`: o modifier compara
  `block.timestamp` com `publishedAt + contestationWindow`, e `canFinalize` usa o mesmo limite no
  estado `Published`. A ocorrência relatada não foi reproduzida; não há defeito confirmado nem
  alteração funcional feita. No nó local, esperar tempo de parede sem novos blocos não equivale a
  avançar o relógio da cadeia.

**Verificação:** leitura das condições no ClaimCase, do cálculo do prazo na bancada e do teste
existente para contestação exatamente no limite (`test/ClaimCase.ts`). A tentativa manual de
reproduzir a ocorrência não confirmou o erro. Não foi executada a validação integral do roteiro nem
o `./init.sh` nesta sessão.

**Próximo passo:** continuar C1–C11 e a leitura cruzada, registrando os resultados do roteiro.
F39 (execução pelos dois) e F19 (confirmação do congelamento) continuam pendentes da dupla. Depois
do acordo, seguir para o deploy na Sepolia (Etapa 6).

## 01/dez/2026 — Etapa V, apoio ao roteiro e conexão da Sepolia

**Feito**
- `docs/guia-tecnico-da-bancada.md`: como o nó, o `deploy.ts` e o `accredit.ts` montam o ambiente (a #0 é dona porque implanta; as contas #1 a #5 são agências porque o `accredit.ts` as credencia), a ponte `frontend/src/contracts/`, as duas formas de conexão, o ciclo de uma ação e o mapa cenário → tela → função do contrato.
- `hardhat.config.ts`: rede `sepolia` com o RPC público da professora como padrão e a chave em `PRIVATE_KEY` (D28). Etapa 6 detalhada no plano.

**Verificação:** `./init.sh` verde. Leitura na Sepolia pelo RPC padrão (`--network sepolia`, chainId 11155111), sem transação, usando a chave pública de teste do Hardhat só para resolver a configuração.

**Próximo passo:** a dupla segue o roteiro (F39) e decide o marco F19.

## 01/dez/2026 — Etapa V, parte 1 (scripts, bancada e roteiro)

**Feito**
- Etapa V criada no plano antes do marco "ClaimCase congelado" (D26); D22 (React + Vite) aprovada.
- `scripts/deploy.ts` (molde boilerplate: grava `addresses.json` por chainId e as ABIs em `frontend/src/contracts/`) e `scripts/accredit.ts`. Atalhos `npm run local:node`, `local:deploy` e `front`.
- Bancada em `frontend/` (React 18 + Vite 6 + ethers 6): carteira (MetaMask ou contas do nó local, D27), avanço de tempo no nó local, painel do dono, submissão com URL canônica e aviso de duplicidade, lista de casos, página do caso com as ações do estado e saque, tabela de agências. Erros customizados aparecem decodificados.
- `docs/roteiro-de-validacao.md`: 12 cenários e leitura cruzada com perguntas da defesa.
- `init.sh` passa a gerar a build da dApp.

**Verificação:** `./init.sh` verde (111 testes + build da dApp). Na bancada, em nó local: caso revertido completo (reputações 80/108/103/103/100 e saque da caução), caso mantido depois de avançar o tempo e finalizado por conta sem papel, aviso de duplicidade, painel do dono (descredenciar, `InvalidConfig`, `NotCurrentlyAccredited`), `AuthorNotAllowed` decodificado. Sem erros no console. **Não testado:** MetaMask (o navegador de teste não tem a extensão).

**Próximo passo:** a dupla executa o roteiro (F39) e decide o marco F19.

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
