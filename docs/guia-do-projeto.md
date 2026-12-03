# Lastro — guia do projeto

> **Fonte única da verdade** sobre contexto, arquitetura e regras do Lastro. Substitui o PDF
> `Lastro_Divisao_dos_Contratos.pdf` (24/nov/2026), que fica em `docs/referencias/` só até ser apagado.
> Decisões estão em [`decisoes.md`](decisoes.md), o plano em [`plano.md`](plano.md) e o andamento
> em [`../feature_list.json`](../feature_list.json) e [`progresso.md`](progresso.md).

INF17402 · Blockchains e Smart Contracts (UFES) · Projeto final · Entrega 2 até **03/dez/2026, 17h**.

## 1. Contexto

O Lastro é um **registro público e auditável de checagens de fatos** na Sepolia. Agências de
checagem credenciadas publicam vereditos sobre conteúdos (identificados pela URL), outras agências
podem contestá-los com caução, um painel de agências não envolvidas revisa os casos contestados e o
resultado alimenta uma **reputação on-chain**. Qualquer pessoa consulta, pela URL, o histórico
completo de uma alegação.

O problema, o fluxo e o que a interface promete estão descritos no texto da Entrega 1:
[`referencias/entrega-1-descricao-dapp.md`](referencias/entrega-1-descricao-dapp.md). A especificação
da disciplina está em [`referencias/especificacao-projeto-final.md`](referencias/especificacao-projeto-final.md).

Nada de texto livre ou dado pessoal vai para a cadeia: só hashes e CIDs do IPFS (privacidade/LGPD).

## 2. Arquitetura

Dois contratos que chamam um ao outro, mais arquivos compartilhados:

```mermaid
flowchart LR
    T["Types.sol + interfaces/<br/>(congelados)"]
    H["FactCheckHub.sol<br/>factory · credenciamento<br/>reputação · orquestração"]
    C["ClaimCase.sol<br/>veredito · contestação · painel<br/>votos · apuração · caução"]
    T -.-> H
    T -.-> C
    H -- "new ClaimCase(...) · canFinalize() · finalize()<br/>settleStake() · outcome() · getPanel() · voteOf()" --> C
    C -- "isAccredited(address)" --> H
```

| Arquivo | Papel |
|---|---|
| `contracts/Types.sol` | Enums `Verdict`, `CaseState`, `Outcome` e structs `Config`, `AgencyInfo`, `CaseSummary`. **Congelado.** |
| `contracts/interfaces/IClaimCase.sol` | O que o Hub enxerga do ClaimCase. **Congelado.** |
| `contracts/interfaces/IFactCheckHub.sol` | O que o ClaimCase enxerga do Hub (`isAccredited`). **Congelado.** |
| `contracts/FactCheckHub.sol` | Contrato principal: factory de casos, agências, reputação e finalização. |
| `contracts/ClaimCase.sol` | Um contrato por alegação: máquina de estados do caso. |

**Regra de ouro:** mudou nome, parâmetro ou retorno em `Types.sol` ou `interfaces/`? Combine com a
dupla antes de commitar. Quem muda fora do próprio contrato quebra o trabalho do colega.

Cada função nos `.sol` tem um cabeçalho (`@dev`) com o que faz, modifiers, requisitos, efeitos e
evento. **O cabeçalho é a documentação**: mudou a regra, mude o cabeçalho junto com o código.

## 3. Quem faz o quê

| | Pessoa A | Pessoa B |
|---|---|---|
| Contrato | `FactCheckHub.sol` | `ClaimCase.sol` |
| Papel | Factory (um ClaimCase por alegação), credenciamento, reputação e orquestração do fim do caso | Máquina de estados do caso: veredito, contestação com caução, painel, votos, apuração e liquidação da caução |
| Modifiers | `onlyOwner`, `onlyAccredited`, `caseExists` | `onlyHub`, `onlyAuthor`, `onlyAccreditedAgency`, `notAuthor`, `notInvolved`, `inState`, `withinContestationWindow`, `beforeReviewDeadline`, `onlyPanelMember` |
| Eventos | `AgencyAccredited`, `AgencyRevoked`, `ClaimSubmitted`, `ReputationUpdated`, `ConfigUpdated`, `OwnershipTransferred` | `VerdictPublished`, `VerdictContested`, `PanelJoined`, `ReviewVoteCast`, `CaseFinalized`, `StakeSettled`, `Withdrawn` |
| Também | Configuração do Hardhat, deploy na Sepolia, testes do Hub e de integração, **dApp**, README | Testes do ClaimCase, vídeo dos testes |

Situação em 01/dez/2026: o **ClaimCase está implementado** (Pessoa B, branch `person-B`, mesclada em
`raphael`). Ajustes posteriores no ClaimCase (decisões D10 e D11) foram feitos na branch `raphael`
com o acordo da Pessoa B e serão revisados por ela na PR para `main`. A Pessoa A concentra o
restante do trabalho (ver [`decisoes.md`](decisoes.md), D16).

## 4. Funções de cada contrato

### FactCheckHub (Pessoa A)

| Função | O que faz | Esforço |
|---|---|---|
| `constructor(Config)` | Define o dono e valida/grava a configuração inicial | Baixo |
| `transferOwnership` | Troca o dono (somente o dono) | Baixo |
| `accreditAgency` | Credencia; no primeiro credenciamento dá reputação inicial e põe na lista; recredenciar preserva o histórico | Baixo |
| `revokeAgency` | Descredencia sem apagar reputação nem histórico | Baixo |
| `setConfig` | Valida e atualiza janelas, caução mínima e painel (vale só para casos novos) | Baixo |
| `submitClaim` | Factory: barra alegação duplicada, cria o ClaimCase com `new`, registra e emite `ClaimSubmitted` | Médio |
| `finalizeCase` | Orquestra o fim do caso: `canFinalize → finalize → reputação → settleStake` | Médio |
| `_applyReputation` | Aplica as regras de reputação (seção 7) e atualiza os contadores | Alto |
| `_changeReputation` | Soma o ajuste à pontuação e emite `ReputationUpdated` | Baixo |
| `isAccredited`, `getAgency`, `agenciesCount`, `listAgencies`, `casesCount`, `listCases` | Leituras, com paginação para ranking e feed | Baixo |

### ClaimCase (Pessoa B)

| Função | O que faz | Esforço |
|---|---|---|
| `constructor(...)` | Guarda hub, hash, CID do snapshot, autor e cópia da configuração; estado `Open` | Baixo |
| `publishVerdict` | O autor (credenciado) publica o veredito e abre a janela de contestação | Baixo |
| `contest` | `payable`: valida caução e janela, registra contestante e prazo de revisão | Médio |
| `joinPanel` | Entrada voluntária; quando o painel enche, o caso vai para `InReview` | Médio |
| `castVote` | Um voto por revisor (credenciado), com contagem por veredito | Médio |
| `canFinalize` | Regras de tempo e quórum (sempre `false` depois de `Finalized`) | Médio |
| `finalize` | Apuração: sem contestação, falta de quórum, maioria estrita e empate | Alto |
| `settleStake` | Converte a caução em créditos: devolve ao contestante ou divide entre os revisores vencedores | Alto |
| `withdraw` | Saque por pull payment, checks-effects-interactions e trava de reentrância | Médio |
| `getPanel`, `voteOf`, `getSummary`, `_tallyWinner`, `_canFinalize` | Leituras e auxiliares | Baixo |

## 5. Pontos de integração (não mudam sem acordo)

| Chamada | Direção | Quando | Observação |
|---|---|---|---|
| `new ClaimCase(hub, contentHash, snapshotCid, author, config)` | Hub → deploy | `submitClaim` | Assinatura congelada |
| `isAccredited(addr)` | ClaimCase → Hub | modifiers de agência | |
| `canFinalize()` | Hub → ClaimCase | início de `finalizeCase` | `false` depois de `Finalized` |
| `finalize()` | Hub → ClaimCase | `finalizeCase` | `onlyHub`; executa uma única vez |
| `outcome()`, `finalVerdict()`, `author()`, `contestant()`, `getPanel()`, `voteOf()` | Hub lê ClaimCase | `_applyReputation` | Somente leitura |
| `settleStake()` | Hub → ClaimCase | fim de `finalizeCase` | `onlyHub`; uma vez; só gera créditos, o ETH sai no `withdraw` |

**Consequência importante:** o Hub embute o bytecode do ClaimCase para poder usar `new`. Se o
ClaimCase mudar depois do deploy do Hub, o Hub implantado continua criando casos com o código antigo;
para usar a versão nova é preciso reimplantar o Hub (novo endereço, recredenciar agências, casos
antigos ficam no Hub antigo). Por isso existe o marco **"ClaimCase congelado"** antes do deploy na
Sepolia.

## 6. Ciclo de vida do caso, funções e eventos

| Passo | Função | Quem chama | Condições | Evento (estado) |
|---|---|---|---|---|
| Registrar alegação | `Hub.submitClaim` | agência credenciada | `contentHash` ainda não usado | `ClaimSubmitted` (`Open`) |
| Publicar veredito | `publishVerdict` | autor, credenciado | estado `Open` | `VerdictPublished` (→ `Published`) |
| Contestar | `contest` | outra agência credenciada | `Published`, dentro da janela, caução ≥ `minStake` | `VerdictContested` (→ `Contested`) |
| Formar painel | `joinPanel` | agência credenciada não envolvida | `Contested`, antes do prazo; o último a entrar leva a `InReview` | `PanelJoined` |
| Votar | `castVote` | membro do painel, credenciado | `InReview`, antes do prazo, um voto por membro | `ReviewVoteCast` |
| Finalizar | `Hub.finalizeCase` | qualquer pessoa | `canFinalize()` verdadeiro | `CaseFinalized`, `ReputationUpdated`, `StakeSettled` (→ `Finalized`) |
| Sacar | `withdraw` | beneficiário | crédito maior que zero | `Withdrawn` |

Os seis eventos do ciclo de vida do ClaimCase (`VerdictPublished`, `VerdictContested`, `PanelJoined`,
`ReviewVoteCast`, `CaseFinalized` e `StakeSettled`) têm `bytes32 indexed contentHash`. `Withdrawn`
é a exceção: indexa a conta que sacou, não o hash. A página de consulta calcula o hash da URL,
encontra o `ClaimSubmitted` no Hub desde o bloco de deploy e, a partir desse bloco, filtra no
ClaimCase específico os seis eventos do ciclo de vida. O script de deploy grava esse bloco em
`frontend/src/contracts/deployment-blocks.json`. Cada consulta é dividida em intervalos de até
50 mil blocos para respeitar o limite do RPC público, reconstruindo a linha do tempo sem guardar
histórico no estado. O "caso" de um log é esse hash mais o endereço do contrato que o emitiu.

**Identificação do conteúdo:** `contentHash = keccak256(UTF-8 da URL canônica)`. A normalização da
URL está na decisão D13 e é implementada uma única vez em `shared/canonical-url.js`, usado pelos
testes e pela dApp.

## 7. Regras de reputação

Pontuação inicial: **100** no primeiro credenciamento. Valores nas constantes do Hub.

| Situação | Autor | Contestante | Revisores |
|---|---|---|---|
| Mantido, sem contestação | +2 | — | — |
| Mantido, contestação rejeitada | +5 | −5 | +3 para quem votou no veredito vencedor |
| Revertido pelo painel | −20 | +8 | +3 para quem votou no veredito vencedor |
| Inconclusivo | 0 | 0 | 0 |

Contadores de `AgencyInfo`:

- **Autor:** `verdictsPublished++` em todo caso finalizado (inclusive inconclusivo); `verdictsUpheld++` se mantido; `verdictsReverted++` se revertido.
- **Revisores** (só em mantido com contestação e em revertido): `reviewsDone++` **apenas para quem votou** (D14); `reviewsWithMajority++` e +3 para quem votou no `finalVerdict`.
- Reputação pode ficar negativa. Agência descredenciada continua recebendo os efeitos dos casos em que já atuou.

## 8. Cuidados técnicos

- **Tamanho do bytecode:** limite de 24 KB por contrato (EIP-170). O Hub carrega o bytecode do ClaimCase. Otimizador ligado em todos os perfis, erros customizados em vez de strings, ClaimCase enxuto. O teste `test/BytecodeSize.ts` vigia o limite.
- **Reentrância:** no `withdraw` o crédito é zerado antes de enviar o ETH, e há uma trava booleana.
- **Dados pessoais:** nada de texto livre on-chain, só hashes e CIDs.
- **Veredito nulo:** `Verdict.None` nunca é veredito nem voto válido.
- **Listas:** nada de laços sobre arrays grandes em escritas; as listagens do Hub são paginadas. O único laço em escrita é sobre o painel (`panelSize`, um `uint8`).
- **Divisão da caução:** só há divisão quando o resultado é mantido com contestação, o que exige quórum; como o Hub garante `minVotes ≥ 1`, sempre há ao menos um revisor vencedor (não há divisão por zero).

## 9. Limitações conhecidas

- **Caso preso em `Open`:** se o autor nunca publica o veredito (ou é descredenciado antes), o caso não pode ser finalizado e aquele `contentHash` fica bloqueado para sempre. Corrigir exigiria mudar a struct `Config` (congelada). Decisão D12: documentar e a dApp guiar o autor a publicar logo após submeter.
- **Painel que não enche:** se menos de `panelSize` agências entrarem até o prazo, não há votação; o caso finaliza como inconclusivo e a caução volta ao contestante.
- **Histórico do RPC público:** a consulta por URL usa o RPC da Sepolia sem indexador externo (D32). O RPC limita cada busca a 50 mil blocos e poda parte do histórico; por isso a dApp começa no bloco de deploy do Hub, mas logs mais antigos que a retenção do provedor podem não estar disponíveis.

## 10. Cobertura dos requisitos da especificação

| Requisito | Onde é atendido | Feature(s) |
|---|---|---|
| dApp acessível via http (Labgrad3 ou nuvem) | `frontend/` publicado na fase de fechamento | F23–F31, F33 |
| Contratos na Sepolia | deploy com o script da Etapa 6 | F20–F22 |
| Todo o código no GitHub | repositório `barbara-aper/lastro`, PR `raphael → main` | — |
| Modifiers | 3 no Hub e 9 no ClaimCase | F03, F07, F10 |
| Eventos capturados pela interface | 13 eventos; listeners ethers.js e consulta de logs | F24–F28 |
| Contract Factory que cria e chama os contratos criados | `submitClaim` cria; `finalizeCase` chama `canFinalize`, `finalize`, `settleStake` e lê o resultado | F15, F17 |
| Ferramenta de testes unitários | Hardhat 3 + Mocha + Chai, todos os testes em português | F02–F18 |
| Vídeo de 2–3 min dos testes | marco da Entrega 2 | F34 |

## 11. Como trabalhar no repositório

- Setup e checagem completa: `./init.sh` (instala dependências, compila, faz typecheck e roda os testes).
- Testes: `npx hardhat test`. Typecheck: `npx hardhat build && npx tsc --noEmit`.
- Testes em TypeScript (Mocha + Chai + ethers), **em português**. Os testes dos contratos ficam em `test/contratos/`, os da lógica da dApp em `test/dapp/` (um arquivo por módulo de `frontend/src/lib/` ou `shared/`) e os contratos auxiliares em `test/*.sol`. Cada teste cobre uma regra; casos parecidos ficam no mesmo teste, em vez de um teste por variação (D33).
- `artifacts/`, `cache/` e `types/` são gerados pelo build e não vão para o git.
- Ao terminar uma feature: marcar `"passes": true` em `feature_list.json` (só com os testes passando) e registrar a sessão em `docs/progresso.md`.
