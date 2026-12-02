# Guia técnico da bancada

Como o código monta o ambiente local, por que as contas #1 a #5 já sobem credenciadas e onde fica,
no código, o que cada cenário do [roteiro de validação](roteiro-de-validacao.md) exercita.

> Os números de linha apontam para o código no estado da Etapa V. Se o código mudar, procure pelo
> nome da função.

## 1. Visão geral: três processos

```
 terminal 1                 terminal 2                          terminal 3
 npm run local:node         npm run local:deploy                npm run front
 ┌──────────────────┐       ┌──────────────────────────┐       ┌─────────────────────────┐
 │ hardhat node     │◀──────│ scripts/deploy.ts        │       │ Vite + React (bancada)  │
 │ blockchain em    │  RPC  │  implanta o Hub (#0)     │──────▶│ lê addresses.json e ABIs│
 │ memória, 31337   │◀──────│ scripts/accredit.ts      │ grava │ fala com o nó por RPC   │
 │ 127.0.0.1:8545   │       │  credencia #1 a #5       │       │ http://localhost:5173   │
 └──────────────────┘       └──────────────────────────┘       └─────────────────────────┘
          ▲                     frontend/src/contracts/                     │
          └─────────────────────────── JSON-RPC ────────────────────────────┘
```

Os atalhos ficam no [`package.json`](../package.json) da raiz:

| Atalho | Comando real |
|---|---|
| `npm run local:node` | `hardhat node` |
| `npm run local:deploy` | `hardhat run scripts/deploy.ts --network localhost && hardhat run scripts/accredit.ts --network localhost` |
| `npm run front` | `npm --prefix frontend run dev` |

## 2. Terminal 1: o nó local e as 20 contas

`hardhat node` sobe uma blockchain de desenvolvimento em memória, com chainId **31337**, ouvindo em
`http://127.0.0.1:8545`.

Ao subir, o nó cria **20 contas** a partir de um mnemônico fixo, o padrão do Hardhat
(`test test test … junk`). Cada conta recebe 10.000 ETH de teste. O nó imprime os endereços e as
chaves privadas dessas contas.

**As contas são sempre as mesmas.** O mnemônico não muda, então a conta #0 de hoje tem o mesmo
endereço e a mesma chave que a de amanhã ou que a do computador da sua dupla. Por isso as chaves
que você importou na MetaMask continuam valendo depois de reiniciar o nó.

**O estado não fica salvo.** Contratos, casos e reputações existem só enquanto o terminal 1 está
aberto. Ao parar o nó, tudo some. Por isso, depois de reiniciar, é preciso rodar o
`local:deploy` de novo.

## 3. Terminal 2: quem deixa as contas credenciadas

**Nenhuma conta nasce credenciada.** Quem credencia é o `npm run local:deploy`, que roda dois
scripts em sequência.

### 3.1 `scripts/deploy.ts`: a conta #0 vira dona

Em [`scripts/deploy.ts`](../scripts/deploy.ts):

1. `network.create()` conecta à rede escolhida em `--network` (aqui, `localhost`, que o Hardhat 3
   já conhece).
2. `ethers.getSigners()` devolve as contas do nó em ordem. A primeira, `deployer`, é a **#0**.
3. O script escolhe a configuração pelo chainId. Em 31337, usa `CONFIGS.local`: contestação de 5
   min, revisão de 10 min, caução mínima de 0,001 ETH, painel de 3 e quórum de 2.
4. `ethers.deployContract("FactCheckHub", [config])` envia a transação de criação **assinada pela
   #0**.
5. O construtor do Hub
   ([`FactCheckHub.sol:113`](../contracts/FactCheckHub.sol#L113)) grava `owner = msg.sender`. Como
   quem assinou foi a #0, **a #0 vira a dona**.
6. `saveFrontendFiles` grava a ponte para o front, descrita na seção 4.

O endereço do Hub também se repete: `0x5FbDB2315678afecb367f032d93F642f64180aa3`. Ele é calculado a
partir do endereço de quem implanta e do nonce dessa conta. Num nó recém-iniciado, a #0 implanta
com nonce 0, então o resultado é sempre o mesmo.

### 3.2 `scripts/accredit.ts`: as contas #1 a #5 viram agências

Em [`scripts/accredit.ts`](../scripts/accredit.ts):

1. O script lê o endereço do Hub em `frontend/src/contracts/addresses.json`, na chave do chainId
   atual. Se não houver Hub nessa rede, para com uma mensagem de erro.
2. A lista de agências:
   - **sem a variável `AGENCIES`**, usa `signers.slice(1, 6)`, ou seja, as contas **#1 a #5**;
   - **com `AGENCIES=0x...,0x...`**, usa os endereços informados. É assim que vai ser na Sepolia.
3. Para cada agência, chama `hub.accreditAgency(agency)`. O `hub` foi obtido com
   `getContractAt` usando o primeiro signer, então **a transação é assinada pela #0**, a dona.
   Isso passa pelo `onlyOwner`.
4. Agências que já estão credenciadas são puladas. No fim, o script confere `isAccredited` de cada
   uma.

O que `accreditAgency` faz no contrato
([`FactCheckHub.sol:136`](../contracts/FactCheckHub.sol#L136)):
- marca `accredited = true`;
- na **primeira vez**, também grava `accreditedAt`, dá reputação **100** e coloca a agência em
  `_agencyList`, que alimenta a tabela de agências.

Resumindo: **os papéis existem só no contrato, não no front nem na MetaMask.** A #0 é dona porque
implantou o Hub. As contas #1 a #5 são agências porque a #0 as credenciou. As contas da #6 em diante
não têm papel nenhum.

## 4. A ponte entre os scripts e o front

O `deploy.ts` grava três arquivos em `frontend/src/contracts/`:

| Arquivo | Conteúdo | Quem usa |
|---|---|---|
| `addresses.json` | `{ "31337": "0x5FbD…" }`, com um endereço por rede. Um deploy novo mescla com os outros. | `hubAddressFor(chainId)` em [`chain.js`](../frontend/src/lib/chain.js) |
| `FactCheckHub.json` | `{ abi }` do Hub | `hubContract` e a decodificação de erros |
| `ClaimCase.json` | `{ abi }` do ClaimCase | `caseContract`, que lê cada caso pelo endereço que o Hub devolve |

Assim, o front não tem endereço fixo no código. Ele pergunta à carteira em qual rede está e
procura o Hub daquela rede. Se não achar, a bancada mostra o aviso de que não há Hub implantado
nessa rede. É assim que o mesmo front vai servir para a Sepolia depois da Etapa 6.

## 5. Terminal 3: como a bancada conecta e reconhece os papéis

### 5.1 Duas formas de conectar (D27)

Em [`App.jsx`](../frontend/src/App.jsx):

| Forma | Código | Quem assina |
|---|---|---|
| **Conta do nó local** | `onUseLocalAccount(i)` chama `connectLocalNode()`, que cria um `JsonRpcProvider` para `127.0.0.1:8545`. Depois lê a lista com `eth_accounts` e usa `provider.getSigner(i)`. | O próprio `hardhat node`. As contas dele ficam destravadas, então ele assina sem pedir confirmação. |
| **MetaMask** | `onConnectMetaMask()` chama `connectMetaMask()`, que cria um `BrowserProvider(window.ethereum)` e envia `eth_requestAccounts`. | A MetaMask, com as chaves que você importou. |

As duas caminham para `connectWith(provider, mode, i)`, que guarda `{ provider, signer, account,
chainId }`. Daí em diante, o resto da bancada não sabe qual das duas está em uso.

Importar na MetaMask as chaves #0 a #5 dá **os mesmos endereços** do seletor. Então os papéis
são os mesmos: a #0 importada também é a dona, e as contas #1 a #5 importadas também são agências.

### 5.2 Como a bancada sabe o papel da conta

O front **não guarda papéis**. A cada bloco, pergunta ao contrato (`App.jsx`, efeito
"Dados gerais do Hub"):
- `hub.owner()`: se for igual à conta conectada, `isOwner` fica verdadeiro e o painel do dono
  aparece;
- `hub.isAccredited(conta)`: mostra "agência credenciada" na barra da carteira.

Os rótulos "(dona do Hub)" e "(agência)" no seletor do [`WalletBar`](../frontend/src/components/WalletBar.jsx)
são só uma dica fixa, e valem para o deploy padrão. Se você descredenciar a #3 pelo painel do dono,
o seletor continua escrevendo "(agência)". Já a barra da carteira, que consulta o contrato, passa a
mostrar "sem papel".

### 5.3 O ciclo de uma ação

1. O botão chama `send(label, () => contrato.funcao(...))` ([`App.jsx`](../frontend/src/App.jsx),
   seção "transacoes").
2. `send` envia a transação, espera o `wait()` e mostra o resultado na faixa de status
   ([`TxStatus`](../frontend/src/components/TxStatus.jsx)).
3. Se der certo, incrementa `version`. Além disso, todo bloco novo também incrementa `version`, pelo
   `provider.on("block")`, mesmo que a transação venha de outra aba ou da MetaMask.
4. Toda leitura (lista de casos, detalhe do caso, agências) depende de `version`, então é refeita
   sozinha.
5. Se der erro, `describeError` ([`chain.js`](../frontend/src/lib/chain.js)) decodifica o erro
   customizado usando as ABIs dos dois contratos. Assim aparece `AuthorNotAllowed()` em vez de um
   hexadecimal.

### 5.4 Avanço de tempo

O componente [`TimeTravel`](../frontend/src/components/TimeTravel.jsx) só aparece quando o chainId é
31337. Ele chama `increaseLocalTime(s)`, que envia `evm_increaseTime` e depois `evm_mine`. Esses
dois métodos só existem em nós de desenvolvimento.

O bloco minerado já carrega o novo `timestamp`, que é o "agora" usado pelas contagens regressivas e
pelos prazos do contrato (`block.timestamp`). Na Sepolia, o tempo passa de verdade, e por isso a
configuração da demo (D17) usa janelas curtas.

## 6. Mapa: cenário → tela → código do contrato

As ações da página do caso ([`CaseDetail.jsx`](../frontend/src/components/CaseDetail.jsx), bloco
"Ações") aparecem **pelo estado do caso, não pelo papel da conta**. Quem barra uma conta sem
permissão é o modifier do contrato. É isso que os cenários de acesso validam.

| Cenário | Ação na bancada | Função no contrato | Regra principal (onde ler) |
|---|---|---|---|
| todos | Submeter alegação ([`SubmitClaim`](../frontend/src/components/SubmitClaim.jsx); exceção: o formulário só aparece para agência credenciada) | `FactCheckHub.submitClaim` ([L189](../contracts/FactCheckHub.sol#L189)) | `onlyAccredited`; hash ≠ 0; CID não vazio; `ClaimAlreadyExists`; `new ClaimCase(...)` (factory) |
| todos | Publicar veredito | `ClaimCase.publishVerdict` ([L211](../contracts/ClaimCase.sol#L211)) | `onlyAuthor`, `onlyAccreditedAgency` (D10), estado `Open`; abre a janela de contestação |
| C1 | +5 min, depois Finalizar | `FactCheckHub.finalizeCase` ([L218](../contracts/FactCheckHub.sol#L218)) → `ClaimCase._canFinalize` ([L319](../contracts/ClaimCase.sol#L319)) | `Published` e janela vencida → mantido; autor +2 em `_applyReputation` ([L320](../contracts/FactCheckHub.sol#L320)) |
| C2, C3 | Contestar com caução | `ClaimCase.contest` ([L235](../contracts/ClaimCase.sol#L235)) | `notAuthor`, dentro da janela, `msg.value ≥ minStake`; abre o prazo de revisão |
| C2 a C7 | Entrar no painel | `ClaimCase.joinPanel` ([L262](../contracts/ClaimCase.sol#L262)) | `notInvolved` (nem autor nem contestante), sem repetir, antes do prazo; painel cheio → `InReview` |
| C2 a C5, C7 | Votar | `ClaimCase.castVote` ([L289](../contracts/ClaimCase.sol#L289)) | `onlyPanelMember`, `onlyAccreditedAgency`, um voto por membro, antes do prazo |
| C2 a C7 | Finalizar caso (qualquer conta) | `finalizeCase` → `finalize` ([L344](../contracts/ClaimCase.sol#L344)) → `_tallyWinner` ([L488](../contracts/ClaimCase.sol#L488)) | quórum e empate decidem mantido, revertido ou inconclusivo |
| C2 a C7 | Reputações na tabela | `_applyReputation` e `_applyReviewersReputation` ([L320](../contracts/FactCheckHub.sol#L320), [L351](../contracts/FactCheckHub.sol#L351)) | mantido: autor +5 e contestante −5; revertido: autor −20 e contestante +8; maioria +3; quem não votou não conta (D14) |
| C2, C3 | Sacar | `settleStake` ([L380](../contracts/ClaimCase.sol#L380)) e `withdraw` ([L423](../contracts/ClaimCase.sol#L423)) | pull payment: `finalize` só credita em `credits`, e cada um saca o seu |
| C6 | Painel que não enche | `_canFinalize` | prazo da revisão vencido com painel incompleto → inconclusivo |
| C8 | Aviso de duplicidade | `shared/canonical-url.js` + `hub.caseOf(hash)` | mesma URL canônica → mesmo `contentHash` → `ClaimAlreadyExists` |
| C9 | Ações com a conta errada | modifiers do Hub ([L86–L100](../contracts/FactCheckHub.sol#L86)) e do ClaimCase ([L112–L171](../contracts/ClaimCase.sol#L112)) | cada erro decodificado na faixa de status |
| C10 | Descredenciar no meio do caso | `revokeAgency` ([L159](../contracts/FactCheckHub.sol#L159)) | o ClaimCase consulta `hub.isAccredited` a cada ação (D07, D10) |
| C11 | Credenciar de novo | `accreditAgency` ([L136](../contracts/FactCheckHub.sol#L136)) | `accreditedAt ≠ 0` → preserva reputação e histórico |
| C12 | (avaliação) | `getSummary` ([L459](../contracts/ClaimCase.sol#L459)), `listCases`, `listAgencies`, eventos | as leituras bastam para a dApp sem indexador? |
| — | Painel do dono | `setConfig` ([L170](../contracts/FactCheckHub.sol#L170)) → `_validateConfig` ([L295](../contracts/FactCheckHub.sol#L295)) | vale só para casos novos: o ClaimCase copia a config no construtor |

## 7. Problemas comuns

| Sintoma | Causa | O que fazer |
|---|---|---|
| "Nó local não respondeu" | Terminal 1 parado | `npm run local:node` |
| Aviso "nenhum Hub nesta rede" | Front conectado a uma rede sem entrada em `addresses.json` (ex.: MetaMask na rede errada) | Trocar de rede na MetaMask ou rodar o deploy na rede certa |
| Lista vazia ou erro de chamada depois de reiniciar o nó | O nó novo não tem o Hub, mas `addresses.json` ainda aponta para ele | `npm run local:deploy` e recarregar a página |
| MetaMask: "nonce too high" ou transação travada | A MetaMask guarda os nonces do nó antigo | Configurações → Avançado → Limpar dados da aba de atividade |
| MetaMask mostra 0 ETH ou não conecta | Rede cadastrada com chainId errado (1337) | Usar chainId **31337** e RPC `http://127.0.0.1:8545` |
| `AlreadyAccredited` no painel do dono | A conta já é agência | Normal. O `accredit.ts` pula esse caso; o painel do dono não pula. |

## 8. E na Sepolia?

Os mesmos dois scripts, com `--network sepolia`. O que muda:
- **Quem implanta:** a conta da chave configurada em `PRIVATE_KEY`, que vira a dona.
- **Configuração:** a da demo, `CONFIGS.demo` (D17), com painel de 1 e quórum de 1.
- **Agências:** vêm de `AGENCIES=...`, com os endereços da dupla.
- **Front:** uma entrada nova em `addresses.json`, com o chainId 11155111. O seletor "Conta do nó
  local" e o avanço de tempo não se aplicam: lá, só MetaMask.

O passo a passo está na Etapa 6 do [plano](plano.md#etapa-6-em-detalhe-sepolia).
