# Roteiro de validação (Etapa V)

> Objetivo: as duas pessoas dominarem o código dos dois contratos e verem o fluxo inteiro
> funcionando antes do marco **"ClaimCase congelado"** (F19). Ver D26 em [`decisoes.md`](decisoes.md).
> Duração estimada: 1h30 a 2h para os cenários + 30 min de leitura cruzada.
>
> Para entender como o ambiente é montado (quem credencia as contas, como a bancada conecta) e
> onde fica no código cada cenário, leia antes o [`guia-tecnico-da-bancada.md`](guia-tecnico-da-bancada.md).

Ao final, registre em [`progresso.md`](progresso.md) o resultado de cada cenário (✅ ou o problema
encontrado). Problema encontrado vira correção com teste automatizado ou limitação documentada.

## 1. Preparação

Três terminais, na raiz do repositório:

```bash
npm run local:node        # terminal 1: nó local (deixe aberto)
npm run local:deploy      # terminal 2: implanta o Hub e credencia as contas #1 a #5
npm run front             # terminal 3: bancada em http://localhost:5173
```

Na bancada, escolha a conta em **"Conta do nó local"**. Não precisa de MetaMask: a bancada assina
direto com as contas do `hardhat node` (só funciona no nó local).

| Conta | Papel na configuração local |
|---|---|
| #0 | dona do Hub (painel do dono) |
| #1 a #5 | agências credenciadas |
| #6 em diante | contas sem papel (para testar recusas) |

Configuração local (em `scripts/deploy.ts`): contestação 5 min, revisão 10 min, caução mínima
0,001 ETH, painel de 3, quórum 2. Use os botões **+5 min / +10 min** para vencer os prazos.

**Recomeçar do zero:** pare o terminal 1 (Ctrl+C), rode de novo `npm run local:node` e
`npm run local:deploy` e recarregue a página.

**Opcional, MetaMask:** adicione a rede `http://127.0.0.1:8545` (chainId 31337, moeda ETH) e importe
as chaves privadas das contas #0 a #5, que o terminal 1 imprime ao iniciar. Depois de reiniciar o nó,
limpe o histórico da conta na MetaMask (Configurações → Avançado → Limpar dados da aba de atividade),
senão ela usa nonces antigos.

## 2. Cenários

As reputações estão como **variação** (todas começam em 100), para os cenários poderem ser feitos em
sequência no mesmo deploy. Use uma URL diferente em cada cenário. CIDs podem ser qualquer texto
(ex.: `bafy-teste-1`); a bancada não sobe arquivos para o IPFS.

Em todos: confira a linha do caso na lista, a página do caso e a tabela de agências.

### C1. Mantido sem contestação
1. #1 submete uma URL. A página do caso abre sozinha em **Aberto** e o caso aparece na lista como
   "Aguardando veredito" (D12).
2. #1 publica o veredito **Verdadeiro**. Estado **Publicado**, contagem "faltam 5 min".
3. O botão **Finalizar** não aparece. Clique **+5 min**: aparece "encerrado, pode finalizar".
4. Com a conta #6 (sem papel), clique **Finalizar caso**.

**Esperado:** Mantido, veredito final Verdadeiro. #1: reputação +2, publicados +1, mantidos +1.

### C2. Contestação rejeitada (caução dividida)
1. #1 submete e publica **Verdadeiro**.
2. #2 contesta com 0,001 ETH. Estado **Contestado**, prazo de revisão "faltam 10 min".
3. #3, #4 e #5 entram no painel. Com o terceiro, o estado vira **Em revisão**.
4. Votos: #3 Verdadeiro, #4 Verdadeiro, #5 Falso. Com os 3 votos, **Finalizar** aparece sem esperar.
5. Qualquer conta finaliza.

**Esperado:** Mantido. #1 +5 (mantidos +1); #2 −5; #3 e #4 +3 (revisões +1, com a maioria +1);
#5 reputação igual (revisões +1, com a maioria +0). #3 e #4 veem **Sacar 0.0005 ETH** e sacam;
#2 e #5 não têm saldo.

### C3. Revertido
Como C2, mas com os votos #3 Falso, #4 Falso, #5 Verdadeiro.

**Esperado:** Revertido, veredito final Falso. #1 −20 (revertidos +1); #2 +8; #3 e #4 +3; #5 igual
(revisões +1). #2 vê **Sacar 0.001 ETH** (caução devolvida) e saca.

### C4. Inconclusivo por falta de quórum
1. Submeter, publicar, #2 contesta, #3, #4 e #5 entram no painel.
2. Só #3 vota. Clique **+10 min** e finalize.

**Esperado:** Inconclusivo, veredito final igual ao original. Ninguém muda de reputação; #1 tem
publicados +1. #3, #4 e #5 **não** ganham revisões (D14: no inconclusivo ninguém conta). #2 saca a caução.

### C5. Inconclusivo por empate
Como C4, mas os três votam: Verdadeiro, Falso e Enganoso (1 voto cada). Finalizar aparece sem esperar.

**Esperado:** Inconclusivo, reputações iguais, caução devolvida a #2.

### C6. Painel que não enche
1. Submeter, publicar, #2 contesta, só #3 entra no painel.
2. **+10 min** e finalize.

**Esperado:** Inconclusivo, caução devolvida. (Limitação conhecida: se ninguém se voluntariar, o caso
só se resolve no fim do prazo.)

### C7. Revisor que não vota
1. Submeter, publicar, #2 contesta, #3, #4 e #5 entram no painel.
2. #3 e #4 votam Verdadeiro; #5 não vota. **+10 min** e finalize.

**Esperado:** Mantido. #5 **não** ganha revisões (D14). Caução dividida entre #3 e #4.

### C8. Duplicidade (D01, D13)
1. Digite uma URL já usada com outra grafia, ex.: `HTTPS://WWW.exemplo.com/noticia/?utm_source=zap#topo`.

**Esperado:** a bancada mostra a URL canônica, o mesmo contentHash e o aviso "Já existe caso para
esta URL" com o botão para abrir o caso. Clicar em Submeter mesmo assim mostra
`ClaimAlreadyExists(endereço do caso)`.

### C9. Regras de acesso (os erros aparecem decodificados na faixa de status)
| Tentativa | Erro esperado |
|---|---|
| #1 (autor) contesta o próprio veredito | `AuthorNotAllowed()` |
| #6 (sem papel) contesta | `NotAccredited()` |
| #2 (contestante) entra no painel | `AuthorNotAllowed()` |
| #3 entra no painel duas vezes | `AlreadyInPanel()` |
| #3 vota duas vezes | `AlreadyVoted()` |
| #6 tenta votar | `NotPanelMember()` |
| #2 tenta publicar o veredito de um caso de #1 | `NotAuthor()` |
| Contestar com caução 0.0001 | `InsufficientStake()` |
| Contestar depois de **+5 min** | `ContestationWindowClosed()` |
| Painel do dono: quórum maior que o painel | `InvalidConfig()` |
| Painel do dono: descredenciar quem não está credenciado | `NotCurrentlyAccredited()` |

O painel do dono só aparece para a conta #0, e a submissão só para agências credenciadas.

### C10. Revogação no meio do caso (D07, D10)
1. Submeter, publicar, #2 contesta, #3, #4 e #5 entram no painel. #3 vota Falso.
2. Com #0, descredencie #3 e #1 (autor).
3. #4 vota Falso e #5 vota Verdadeiro (os dois continuam credenciados).
4. Finalize.

**Esperado:** Revertido. #1 (descredenciado) ainda leva −20; #3 (descredenciado depois de votar)
ainda leva +3. Na tabela os dois aparecem como "descredenciada", com o histórico.
Extra: descredencie um revisor **antes** de ele votar e tente votar: `NotAccredited()`.

### C11. Recredenciamento preserva a reputação
1. Com #0, credencie de novo #1 (que está abaixo de 100 depois de C3/C10).

**Esperado:** #1 volta a "credenciada" com a mesma reputação e o mesmo histórico (não volta a 100).

### C12. Superfície dos contratos para a dApp
Enquanto executam os cenários, anotem tudo o que a interface precisaria e os contratos não oferecem.
Perguntas-guia:
- A página do caso tem tudo para o usuário decidir o que fazer? Falta alguma leitura?
- Para a Etapa 7 (linha do tempo, feed, alertas de contestação e de convocação do painel), os eventos
  atuais bastam? Cada evento do ClaimCase leva o `contentHash` indexado?
- Alguma mensagem de erro ficou ambígua para o usuário?

**Este é o último momento para mudar o ClaimCase sem custo.** Depois do marco, só com novo deploy.

#### Respostas registradas para C12 (validação individual, 02/dez)

- **Endereços das agências:** a conta dona precisa dos endereços públicos para credenciar ou
  descredenciar agências; não precisa nem deve obter as chaves privadas delas. No nó local, as
  contas de teste podem ser identificadas pelo terminal do `hardhat node`; fora dele, cada agência
  deve fornecer seu endereço público. Como melhoria de usabilidade para a Etapa 7, a interface pode
  exibir os endereços completos e oferecer uma ação para copiá-los.
- **Eventos e reputação por alegação:** os eventos de ciclo de vida do ClaimCase carregam
  `contentHash` indexado, o que permite filtrar logs pela alegação. A exceção é `Withdrawn`, que
  indexa a conta beneficiária, mas não o `contentHash`; ainda é possível associar esse saque ao
  caso pelo endereço do contrato que emitiu o log e pelo mapeamento do Hub. O evento
  `ReputationUpdated`, emitido pelo Hub, também não inclui `contentHash`. Ainda assim, a dApp pode
  associar as mudanças de reputação à alegação correlacionando, pelo hash da transação, esse evento
  com `CaseFinalized`: o Hub executa a finalização, a atualização de reputação e a liquidação na
  mesma chamada atômica. Para mostrar a variação numérica por alegação, a interface compara a
  reputação anterior com o novo valor emitido. Incluir `contentHash` diretamente em eventos do Hub
  ou em `Withdrawn` exigiria mudança coordenada dos contratos/ABI; não é necessário para montar a
  linha do tempo básica prevista para a Etapa 7.
- **Mensagens de erro:** nomes como `NotAccredited()` e mensagens da biblioteca como
  `network does not support ENS` são úteis para depuração, mas pouco explicativos para o usuário.
  A interface deve traduzi-los para frases com a causa e a ação esperada. No painel do dono, deve
  validar o endereço completo antes de chamar o contrato e orientar a pessoa a informar um endereço
  `0x` válido, em vez de deixar o ethers tentar resolvê-lo como nome ENS.

#### O que ainda fica pendente

As observações abaixo não significam que todas sejam requisitos da entrega. Elas separam melhorias
de interface, um recurso opcional e uma decisão que só é necessária se o escopo dos eventos mudar.

- **Facilitar a identificação das agências (melhoria de interface, Etapa 7):** mostrar os
  endereços públicos completos das agências em um lugar fácil de encontrar, especialmente no painel
  do dono, e permitir copiá-los. Isso evita procurar endereços no terminal ou pedir que a pessoa
  digite um endereço que já está registrado. A conta dona usa o endereço para credenciar ou
  descredenciar; não precisa acessar a chave privada da agência. A validação deve confirmar que o
  valor é um endereço Ethereum válido antes de enviar a transação.
- **Tornar erros compreensíveis (melhoria de interface, Etapa 7):** antes de enviar uma transação,
  validar campos como o endereço da agência. Se o contrato rejeitar a ação, trocar erros conhecidos
  por uma explicação em português e indicar o que fazer — por exemplo, informar que só o dono pode
  credenciar agências, em vez de mostrar apenas `NotOwner`. Se a pessoa rejeitar a transação na
  carteira, ou houver falha de rede, informar isso separadamente; não apresentar esses casos como se
  fossem uma rejeição do contrato.
- **Ações após o prazo de revisão (decisão de UX da dupla):** durante a validação, foi observado que
  os botões "Entrar no painel" e "Votar" continuavam visíveis depois do prazo de revisão. A sugestão
  foi ocultá-los quando o prazo termina, pois nessas condições o contrato já não aceita essas ações;
  deixá-los visíveis pode levar a pessoa a tentar uma transação que será rejeitada. A alteração foi
  retirada para que a dupla decida como quer tratar o caso: ocultar o botão, desabilitá-lo com uma
  explicação ("prazo encerrado") ou manter a ação visível e explicar o erro após a tentativa. Em
  qualquer opção, o contrato continua sendo a autoridade sobre o prazo; o relógio da interface pode
  estar momentaneamente desatualizado.
- **Mostrar a variação de reputação por alegação (recurso opcional):** não é necessário alterar
  contratos para uma primeira versão. A interface pode agrupar `CaseFinalized` e
  `ReputationUpdated` pelo hash da transação e relacionar a atualização às agências daquele caso.
  Como `ReputationUpdated` informa o novo valor, a variação pode ser calculada comparando-o com o
  valor anterior da agência. Isso exige trabalho de leitura e apresentação na dApp, mas não é
  requisito da linha do tempo básica descrita em F24.
- **Decidir se algum evento precisa de `contentHash` (decisão da dupla, apenas se necessário):**
  hoje, `Withdrawn` pode ser associado ao caso pelo endereço do contrato que emitiu o evento; e
  `ReputationUpdated`, à finalização pelo hash da transação. Portanto, a ausência de `contentHash`
  nesses dois eventos não impede os recursos básicos previstos. Só é preciso mudar os eventos se a
  dApp tiver de localizar saques ou mudanças de reputação filtrando diretamente por
  `contentHash`, sem fazer essas associações. Se isso for desejado, decidam e combinem a alteração
  antes do marco de congelamento: mudanças no ClaimCase depois dele exigem um novo deploy do Hub
  para que os novos casos usem o bytecode atualizado. Contratos já implantados e seus eventos
  antigos continuam existindo; a interface teria de considerar os endereços/versões anteriores.

**O que bloqueia o congelamento:** a execução e o registro do roteiro pelas duas pessoas (F39) e a
confirmação conjunta de que o ClaimCase não precisará de mudanças (F19). As melhorias de endereços
e mensagens são de interface e, por si sós, não exigem alterar o ClaimCase. O recurso de reputação
por alegação também pode ser implementado na dApp sem mudar contratos. A decisão sobre eventos só
vira bloqueadora se a dupla concluir que precisa dessa filtragem direta antes do congelamento.

## 3. Leitura cruzada

Cada pessoa explica para a outra o contrato que **não** escreveu, com o código aberto, função por
função, seguindo os cabeçalhos `@dev`. A Pessoa A explica o `ClaimCase.sol`; a Pessoa B explica o
`FactCheckHub.sol`. Depois, respondam às perguntas abaixo sem olhar a resposta.

### ClaimCase (explicado pela Pessoa A)

1. Por que `withdraw` zera o crédito **antes** de enviar o ETH? O que a flag `_withdrawalInProgress` acrescenta?
2. Por que `canFinalize` delega para `_canFinalize` em vez de `finalize` chamar `this.canFinalize()`?
3. Como `_tallyWinner` detecta empate? O que acontece com 2 votos Falso e 1 Verdadeiro, e com 1-1-1?
4. Na contestação rejeitada, para onde vai o resto da divisão da caução? Por que nunca há divisão por zero?
5. Por que `publishVerdict` e `castVote` exigem agência credenciada mesmo para quem já é autor ou membro do painel?
6. Por que só o Hub pode chamar `finalize` e `settleStake`?

<details><summary>Respostas</summary>

1. Padrão checks-effects-interactions: se o destinatário reentrar em `withdraw`, o crédito já está
   zerado. A flag é uma segunda barreira contra reentrância (qualquer reentrada reverte com
   `ReentrantWithdrawal`).
2. `this.canFinalize()` é uma chamada externa ao próprio contrato: custa mais gás e muda o `msg.sender`.
   A função interna reaproveita a regra sem isso (D11).
3. Guarda a maior contagem; se outro veredito empata nela, marca `tie`. 2×1 → vence Falso; 1-1-1 →
   empate → Inconclusivo.
4. Para o primeiro revisor vencedor (na ordem do painel). Mantido com contestação só acontece com
   quórum (`minVotes ≥ 1`, garantido pelo Hub) e com o vencedor igual ao original, então há pelo
   menos um voto vencedor.
5. D07/D10: descredenciar tira a permissão para **novas** ações; sem a checagem, um autor ou revisor
   descredenciado continuaria agindo.
6. Porque a finalização precisa acontecer junto com a reputação, que fica no Hub, na ordem certa
   (finalizar → reputação → caução). Se qualquer um pudesse chamar `finalize` direto, a reputação
   seria pulada.
</details>

### FactCheckHub (explicado pela Pessoa B)

1. Por que o Hub embute o bytecode do ClaimCase e qual a consequência para o deploy?
2. O que impede duas alegações para a mesma notícia? Onde a URL é normalizada e por que fora da cadeia?
3. Qual a ordem dentro de `finalizeCase` e por que a reputação vem entre `finalize` e `settleStake`?
4. Por que `_page` recebe `address[] storage` e como trata `offset` além do fim e `limit` enorme?
5. Recredenciar uma agência zera a reputação? Como o código distingue primeira vez de recredenciamento?
6. Quem conta como revisor em `reviewsDone`? E no inconclusivo?

<details><summary>Respostas</summary>

1. `new ClaimCase(...)` exige o código do ClaimCase dentro do Hub. Mudar o ClaimCase obriga a
   reimplantar o Hub (e recredenciar as agências); daí o marco "ClaimCase congelado". Os dois
   precisam caber nos 24 KB da EIP-170 (hoje ~16,5 KB).
2. `caseOf[contentHash]`: se já existe, `ClaimAlreadyExists(endereço)`. A URL é normalizada em
   `shared/canonical-url.js` (D13, D21) porque manipular texto on-chain é caro e o projeto só guarda
   hashes e CIDs; a dApp e os testes usam o mesmo arquivo.
3. `canFinalize` → `finalize` → `_applyReputation` → `settleStake`. A reputação precisa do resultado
   gravado por `finalize`; a caução não depende da reputação. Uma segunda chamada falha porque
   `canFinalize` é falso em `Finalized`.
4. Para ler a lista direto do storage sem copiá-la inteira. `offset ≥ tamanho` devolve vazio; o
   tamanho da página é `min(limit, restante)`, sem somar `offset + limit` (sem overflow).
5. Não. `accreditedAt == 0` indica primeira vez (grava reputação 100 e entra na lista); no
   recredenciamento só `accredited` volta a `true`.
6. Só quem votou (D14), e só em Mantido com contestação e em Revertido; no Inconclusivo nenhum
   revisor conta.
</details>

## 4. Saída

- [ ] C1 a C11 executados pelas duas pessoas, resultado registrado em `progresso.md`.
- [ ] C12: lacunas anotadas e decididas (corrigir agora ou deixar para a Etapa 7).
- [ ] Leitura cruzada feita.
- [ ] Decisão do marco "ClaimCase congelado" (F19).
