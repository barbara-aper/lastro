# Decisões de projeto

> Registro das decisões do Lastro. Cada uma tem um identificador (D01, D02…) que o código, os
> testes e os outros guias podem citar. Para mudar uma decisão, edite aqui **e** no cabeçalho
> (`@dev`) da função afetada, e avise a dupla.
>
> Status: **vigente** (vale e está aplicada ou será aplicada na etapa indicada) · **proposta**
> (recomendação que ainda precisa de confirmação na etapa indicada) · **a decidir**.

## Decisões de regra de negócio (do planejamento original, 24/nov)

| ID | Decisão | Status |
|---|---|---|
| D01 | **Um caso por alegação.** O `contentHash` é o `keccak256` da URL canônica (D13), calculado fora da cadeia com a mesma regra no front e nos testes. A duplicidade é barrada para sempre. | vigente |
| D02 | **Quem faz o quê no caso.** Só agência credenciada submete alegações; quem submete é o autor e só ele publica o veredito. | vigente |
| D03 | **Painel por voluntariado.** Agências credenciadas e não envolvidas entram até completar `panelSize`; a votação só abre com o painel completo, e cada voto escolhe um dos cinco vereditos. | vigente |
| D04 | **Apuração.** Maioria simples estrita. Empate no primeiro lugar ou menos votos que `minVotes` resulta em `Inconclusive` (veredito original permanece, sem punição). | vigente |
| D05 | **Caução.** Contestação rejeitada: a caução é dividida em partes iguais entre os revisores que votaram no veredito vencedor (o resto da divisão vai para o primeiro deles). Revertido ou inconclusivo: devolvida ao contestante. Tudo sai por `withdraw` (pull payment). | vigente |
| D06 | **Configuração congelada por caso.** Cada ClaimCase guarda uma cópia da configuração do Hub no momento da criação. | vigente |
| D07 | **Descredenciar não apaga nada.** Reputação e histórico permanecem; a agência só perde a permissão para novas ações (ver D10). | vigente |

## Decisões tomadas durante a implementação

| ID | Data | Decisão | Status |
|---|---|---|---|
| D08 | 30/nov | `minStake` **pode ser 0**: a validação de configuração exige só janelas > 0, `panelSize` > 0 e `0 < minVotes ≤ panelSize`. O `settleStake` já trata caução zero. | vigente |
| D09 | 30/nov | `transferOwnership` em **um passo** (sem aceite do novo dono), como no esqueleto. | vigente |
| D10 | 01/dez | `publishVerdict` e `castVote` também exigem `onlyAccreditedAgency`. Antes, um autor ou revisor descredenciado ainda publicava e votava, contrariando D07. | vigente (aplicada) |
| D11 | 01/dez | A regra de `canFinalize` fica em `_canFinalize()` (interna), usada por `canFinalize()` e por `finalize()`, em vez de `this.canFinalize()` (chamada externa ao próprio contrato). | vigente (aplicada) |
| D12 | 30/nov | **Caso preso em `Open`** (autor nunca publica): fica como limitação conhecida, documentada no guia e no README. A dApp guia o autor a publicar logo depois de submeter e destaca casos "aguardando veredito". | vigente |
| D13 | 01/dez | **URL canônica:** esquema e host em minúsculas; sem `www.`; sem `#fragmento`; sem barra no final do caminho; sem parâmetros de rastreamento (`utm_*`, `fbclid`, `gclid`); demais parâmetros em ordem alfabética. `contentHash = keccak256(UTF-8 da URL canônica)`. | vigente (aplicada) |
| D14 | 01/dez | `reviewsDone` conta **só os revisores que votaram** (membro do painel que não votou não conta). | vigente (aplicada) |
| D15 | 30/nov–01/dez | Testes em **TypeScript** (Mocha + Chai + ethers), como pede a especificação, e **todos em português**. | vigente (aplicada) |
| D16 | 01/dez | A Pessoa A concentra o restante do trabalho (Hub, deploy, integração, dApp, README). Ajustes no ClaimCase podem ser feitos na branch `raphael` com o acordo da Pessoa B, que revisa na PR para `main`. | vigente |
| D17 | 30/nov | **Configuração da demo na Sepolia:** `panelSize = 1`, `minVotes = 1` (bastam 3 carteiras: autor, contestante e revisor). Janelas curtas (sugestão: contestação 5 min, revisão 10 min) e `minStake` pequeno (sugestão: 0,001 ETH). Painel maior, empate e falta de quórum são demonstrados pelos testes. | vigente (valores finais na Etapa 6) |
| D18 | 01/dez | **Deploy no molde do hardhat-boilerplate** (o mesmo do projeto Voting-dApp que o usuário já usou): `scripts/deploy.ts` rodado com `npx hardhat run scripts/deploy.ts --network <rede>`, que implanta o Hub e grava ABI e endereço para o front. Substitui o Hardhat Ignition previsto antes. Chaves da Sepolia pelo keystore do Hardhat; nomes e RPC definidos na D28. | vigente (Etapa 6) |
| D19 | 01/dez | `artifacts/`, `cache/` e `types/` são gerados pelo build e ficam fora do git. | vigente |
| D20 | 01/dez | A reputação e o `finalizeCase` são testados com o **ClaimCase real** (sem mock do ClaimCase); esses testes são também os de integração. As Etapas 4 e 5 viram uma só. | vigente (aplicada) |
| D21 | 01/dez | A normalização de URL fica em `shared/canonical-url.js`, **JavaScript puro e sem dependências**, importável pelos testes e pelo navegador. O hash fica com cada lado (`ethers.id(url)` no pacote `ethers` nos testes e no ethers do front). | vigente (aplicada) |
| D22 | 01/dez | Front em **React no molde do hardhat-boilerplate** (componentes `ConnectWallet`, `Dapp`, mensagens de transação, `config.js`), mas com **Vite** no lugar do `react-scripts` (Create React App foi descontinuado). Ethers v6. | vigente (aprovada em 01/dez com a Etapa V) |
| D23 | 01/dez | **Hospedagem da dApp:** GitHub Pages no próprio repositório, publicado por GitHub Actions (`.github/workflows/pages.yml`) a cada push na `main`, em https://barbara-aper.github.io/lastro/. A build usa caminhos relativos (`base: "./"`) e o seletor do nó local só aparece quando a dApp roda em `localhost`. | vigente (03/dez) |
| D24 | 30/nov | Envio do Forms, vídeo dos testes e agendamento da apresentação são **marcos**, sem dono definido por enquanto. | vigente |
| D25 | 01/dez | Complementos da URL canônica (D13): só `http` e `https` são aceitos (outro esquema ou texto que não é URL gera erro na dApp); usuário e senha embutidos (`https://user:senha@host`) são descartados; a porta padrão some; o caminho mantém maiúsculas e minúsculas (caminhos diferenciam caixa); parâmetros repetidos mantêm a ordem original entre si. | vigente (aplicada) |
| D26 | 01/dez | **Etapa V (validação e domínio do código)** antes do marco "ClaimCase congelado": deploy local, bancada em `frontend/` que vira a base da dApp (não é descartável) e roteiro de validação executado pela dupla. Os scripts de deploy e credenciamento e as ações do caso saem das Etapas 6 e 7 e vêm para cá; a Etapa 6 fica só com a Sepolia. | vigente (aprovada em 01/dez) |
| D27 | 01/dez | No nó local, a bancada também conecta **sem MetaMask**, assinando com as contas destravadas do `hardhat node` (seletor "Conta do nó local"), para o roteiro de validação trocar de conta com um clique. Na Sepolia só a MetaMask funciona. | vigente |
| D28 | 01/dez | **Conexão com a Sepolia:** o RPC padrão é o público indicado pela professora (`https://ethereum-sepolia-rpc.publicnode.com`, sem chave de API), via `configVariable("SEPOLIA_RPC_URL", { default })`, que ainda pode ser trocado pelo keystore ou por variável de ambiente. A chave da conta que implanta chama-se `PRIVATE_KEY` (padrão do Voting-dApp) e fica no keystore do Hardhat, equivalente no Hardhat 3 ao `vars`/`.env` do tutorial do Hardhat 2. | vigente (Etapa 6) |
| D29 | 02/dez | **Eventos não ganham `contentHash`.** `Withdrawn` (ClaimCase) e `ReputationUpdated` (Hub) continuam sem o hash do conteúdo. O saque se liga ao caso pelo endereço do contrato que emitiu o log, e a reputação se liga à finalização pelo hash da transação (o `finalizeCase` é atômico). Mudar esses eventos alteraria o ClaimCase, o Hub e a ABI às vésperas do congelamento, e a linha do tempo básica (F24) não precisa disso. Origem: C12 do roteiro. | vigente |
| D30 | 02/dez | **Variação de reputação por alegação fica fora da Entrega 2.** É possível só na dApp (agrupar `CaseFinalized` e `ReputationUpdated` pelo hash da transação e comparar com o valor anterior), mas o esforço é médio e compete com a Etapa 7 no prazo de 03/dez. Registrada como melhoria futura; não entra na `feature_list.json`. Origem: C12 do roteiro. | vigente |
| D31 | 02/dez | **Ações com prazo encerrado ficam desabilitadas e explicadas** ("prazo encerrado"), em vez de ocultas ou de deixar o erro aparecer só depois da tentativa. Vale para Contestar (fim da janela de contestação) e para Entrar no painel e Votar (fim do prazo de revisão). O relógio da interface pode estar atrasado, então o contrato continua sendo a autoridade sobre o prazo. Implementada em F42 (Etapa 7). | vigente |
| D32 | 02/dez | **Consulta histórica usa apenas o RPC público da Sepolia**, sem integrar um indexador externo. Para respeitar o limite de consultas, a dApp inicia no bloco de deploy do Hub e divide os logs em intervalos de até 50 mil blocos. Como o RPC poda parte do histórico, logs antigos podem ficar indisponíveis; a dApp apresenta o erro da consulta, sem ocultá-lo. Adequado ao escopo escolar, sem requisito de escala. | vigente |
| D33 | 03/dez | **Suíte de testes enxuta (127 → 50):** um teste por regra, com as variações da mesma regra no mesmo teste (ex.: todas as configurações inválidas, todos os `NotOwner`). Apuração, divisão da caução e saque ficam só na integração com o Hub real (`FactCheckHub.finalize.ts`); o `ClaimCase.ts` (com mock) cobre as regras de cada função. Critério de que nada se perdeu: cobertura de linhas igual ou maior (ClaimCase 98,70% → 99,35%, Hub 100%) e todo erro customizado alcançável continua exercitado. Entrou um teste de reentrância no saque (`MaliciousContestant.sol`). Única linha descoberta: `PanelIsFull`, inalcançável porque o painel cheio muda o estado para InReview antes. | vigente |
