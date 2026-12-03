# Progresso

> Diário de sessões, do mais recente para o mais antigo. Ao fim de cada sessão: o que foi feito,
> como foi verificado e qual é o próximo passo. O estado de cada feature fica em
> [`../feature_list.json`](../feature_list.json).

## 03/dez/2026 — Etapa 7, identidade "Carimbo" e interface minimalista (F47; D35)

**Feito** (só frontend, branch `ui_ux`)
- Paleta e fontes da direção Carimbo em `styles.css` (tokens no `:root`): cabeçalho azul-tinta, dourado só na marca, na aba ativa e no papel da conta, fundo cinza-azulado, cartões sem sombra, selos de estado reajustados.
- Cabeçalho numa barra só: marca "LASTRO" em carimbo, abas e carteira. Slogan "Fatos checados, com registro que ninguém apaga." só na tela inicial; título da aba e ícone com a nova paleta.
- Removidos os textos explicativos: introdução de Nova alegação, Consultar URL, Agências e Administração; dicas de campos; títulos repetidos dos blocos de ação; explicações de reputação, caução e configuração. Indicadores "ao vivo" viraram um ponto ao lado do título.

**Verificação:** `./init.sh` verde (52 testes e build da dApp). No browser local: tela inicial, caso aberto com ação bloqueada e motivo, 375 px sem rolagem horizontal, fonte Archivo carregada na marca, sem erros no console.

**Próximo passo:** a dupla revisa a branch `ui_ux` e decide o merge na `main`.

## 03/dez/2026 — Etapa 7, acabamento visual da interface (F46; D34)

**Feito** (só frontend, branch `ui_ux`; tokens, selos de estado, etapas do caso e "Dados técnicos" já tinham entrado com F45)
- Lista de casos: selo "Aguarda você" e filtro com contador nos casos em que a conta conectada tem o que fazer (publicar, votar ou sacar), pelas mesmas regras de `permissions.js`; "Pronto para finalizar" quando o prazo ou o quórum foi atingido.
- Carregamento com esqueletos (lista e página do caso) e estados vazios explicados (lista, filtro, agências).
- Administração: prazos digitados em minutos (aceita decimais) e enviados em segundos, com a duração legível ao lado.
- Agências: barra de reputação proporcional, numeração e agências descredenciadas esmaecidas.
- Consulta por URL: resumo no topo com o veredito atual ou final e a situação do caso, antes do histórico.
- Título e ícone da aba, `meta description`, link "Pular para o conteúdo", animações desligadas com `prefers-reduced-motion`; contraste dos pares de cor conferido (todos acima de 4,5:1, nível AA).

**Verificação:** `./init.sh` verde (52 testes e build da dApp). No browser local: selo e filtro "Aguarda você" para a autora de um caso aberto, resumo "Aguardando veredito" na consulta, barras de reputação, configuração salva com 5 e 10 min gravada como 300 e 600 s no Hub, 375 px sem rolagem horizontal, sem erros no console.

**Próximo passo:** a dupla revisa a branch `ui_ux` e decide o merge na `main`.

## 03/dez/2026 — Etapa 7, interface voltada ao usuário (F43, F44, F45; D34)

**Feito** (só frontend, branch `ui_ux`)
- Ações do caso conforme o papel da conta: `frontend/src/lib/permissions.js` repete os modifiers do ClaimCase; o que a conta não pode fazer aparece desabilitado com o motivo (ex.: a autora não contesta nem revisa o próprio veredito). Painel de administração só habilita Credenciar ou Descredenciar conforme a situação da agência e valida a configuração antes de enviar.
- Mensagens: sem nome de erro na tela (vai para o console), mensagem genérica para falha não reconhecida, textos revistos (acentos, sem "Hub", "CID" ou "contentHash" como rótulo principal), aviso de transação em etapas (confirmar na carteira, registrando, pronto) e confirmação antes de publicar, contestar, votar e descredenciar.
- Layout: cabeçalho com rede, conta e papel; abas Casos, Consultar URL, Agências, Nova alegação (agência) e Administração (dono); lista de casos com filtro e página do caso lado a lado, com etapas do caso e "Dados técnicos" recolhidos; feed ao vivo em coluna lateral; alertas no topo; barra do ambiente de teste com o avanço de tempo.
- Testes: `test/dapp/permissions.ts` (novo: em cada etapa, a ação fica habilitada exatamente quando o `staticCall` da conta passa) e `test/dapp/errors.ts` (sem nome de erro na mensagem; fallback genérico).

**Verificação:** `./init.sh` verde (52 testes e build da dApp). No browser local, caso completo com as contas #0 a #7: submeter, publicar, contestar, painel de 3, voto, avanço de tempo, finalizar (inconclusivo) e saque da caução; motivos de bloqueio conferidos para autora, contestante, visitante e revisor que já votou; validação da configuração; tela de 375 px sem rolagem horizontal; sem erros no console. **Não testado:** MetaMask na Sepolia (etapas "Confirme na carteira" só aparecem com ela).

**Próximo passo:** a dupla revisa a branch `ui_ux` e decide o merge na `main` (o Pages republica a dApp a cada push na `main`).

## 03/dez/2026 — Etapa 8, dApp publicada (F32 e F33 concluídas)

**Feito**
- A primeira execução do workflow, no merge da PR #2, falhou só no deploy (`Failed to create deployment (status: 404)`): o Pages ainda não estava ativado. A Pessoa B ativou o Pages com Source = GitHub Actions e o workflow foi executado de novo, com sucesso.
- F32 e F33 marcadas como concluídas.

**Verificação:** https://barbara-aper.github.io/lastro/ abriu a dApp, sem o seletor do nó local; a consulta de uma URL respondeu pela Sepolia ("Nenhum caso encontrado") sem carteira e o feed conectou à Sepolia; sem erros no console.

**Próximo passo:** marcos de entrega: vídeo dos testes (F34) e envio do Forms até 17h (F35); depois, a apresentação (F36).

## 03/dez/2026 — Etapa 8, hospedagem no GitHub Pages (F33, parcial)

**Feito**
- `.github/workflows/pages.yml`: a cada push na `main` (ou manualmente), instala e compila o `frontend/` e publica `frontend/dist` no GitHub Pages. URL esperada: https://barbara-aper.github.io/lastro/ (D23 passa a vigente).
- O seletor "Conta do nó local" só aparece quando a dApp roda em `localhost`/`127.0.0.1`; no site publicado ele não teria nó para conectar. O subtítulo da página deixou de ser "bancada de validação".
- README com o link da dApp publicada.

**Verificação:** clone limpo + `npm ci` + `npm run build` em `frontend/` (os mesmos passos do workflow); a build servida em `http://lastro.localhost:8080/lastro/` carregou os assets pelo subcaminho, escondeu o seletor do nó local, consultou uma URL na Sepolia ("Nenhum caso encontrado") e conectou o feed à Sepolia, sem erros no console. O workflow em si ainda não rodou no GitHub.

**Próximo passo (humanos):** ativar o Pages com Source = GitHub Actions, fazer o merge `raphael → main` e conferir a URL pública; então marcar F32 e F33.

## 03/dez/2026 — Etapa 8, README para visitantes (F32, parcial)

**Feito**
- `README.md` reescrito para quem chega ao repositório: o que o Lastro faz, funcionalidades, rede pública na Sepolia, pré-requisitos, instalação, como rodar tudo localmente sem MetaMask, como usar com a Sepolia, testes, como implantar o próprio Hub, estrutura e licença. Decisões e detalhes internos ficam em `docs/`, que o README indica.
- O texto de exemplo do Hardhat (em inglês) e as instruções de OP mainnet, que não se aplicam, saíram.
- `test/contratos/BytecodeSize.ts` é pulado com `--coverage`, para que o comando de cobertura do README não mostre uma falha causada pela instrumentação.

**Verificação:** clone limpo do repositório (com as mudanças desta sessão aplicadas), `npm install`, `npm --prefix frontend install` e `./init.sh`: 50 testes e build da dApp passaram. `npx hardhat test --coverage`: 49 passando e 1 pulado. Links internos do README conferidos.

**Próximo passo:** publicar a dApp (F33, D23) e acrescentar o link ao README; então F32 pode ser marcada.

## 03/dez/2026 — Revisão da suíte de testes (127 → 50)

**Feito**
- Testes reorganizados espelhando o código: `test/contratos/` (BytecodeSize, ClaimCase, FactCheckHub.admin/claims/finalize) e `test/dapp/` (um arquivo por módulo de `frontend/src/lib/` e `shared/`). Os `describe` têm prefixo pela camada (`ClaimCase ·`, `FactCheckHub ·`, `dApp ·`) e os nomes dos testes dizem a regra verificada.
- Cortes e consolidações (D33): as 10 configurações inválidas viraram 1 teste (construtor e `setConfig`); os 4 `NotOwner` viraram 1; a paginação passou de 15 para 3; os 4 testes de `canFinalize` viraram 2; a apuração, a divisão da caução e o saque, que eram testados no ClaimCase com mock e de novo com o Hub real, ficaram só na integração; os 3 inconclusivos viraram 1 teste com três cenários; a URL canônica passou de 10 para 3 (tabela de regras); `waitFor` duplicado em 3 arquivos foi para `test/helpers/fixtures.ts`; o teste de `isAddress` (que testava o ethers, não a dApp) saiu.
- Novo: teste de reentrância no saque. `test/MaliciousContestant.sol` substitui o `RejectingClaimCaseReceiver.sol` e cobre tanto o destinatário que recusa ETH quanto o que tenta sacar de novo dentro do saque (`ReentrantWithdrawal`).
- Nenhum contrato nem código da dApp foi alterado.

**Verificação:** `npx hardhat test --coverage` antes e depois: ClaimCase 98,70% → 99,35% de linhas e Hub 100% → 100%; a única linha descoberta é `PanelIsFull`, inalcançável. Todo erro customizado alcançável aparece em algum teste. `./init.sh` passou: build, typecheck, 50 testes e build do front. Sob `--coverage`, o teste de bytecode falha por causa da instrumentação (documentado no arquivo).

**Próximo passo:** gravar o vídeo dos testes (F34) e seguir para a Etapa 8 (README, hospedagem, PR, Forms).

## 02/dez/2026 — Etapa 7, F41 mensagens de erro e F40 endereços copiáveis

**Feito**
- F41: `frontend/src/lib/errors.js` dá uma frase em português, com causa e ação esperada, para cada um dos 26 erros customizados do Hub e do ClaimCase (o nome do erro fica entre parênteses, para a defesa e a depuração). Recusa na carteira, falha de rede e saldo insuficiente têm mensagens próprias. `describeError` (em `chain.js`) passa a usar essa tradução, então todas as telas que já mostravam erros ganham as frases.
- F41: o painel do dono valida o endereço com `isAddress` antes de enviar; endereço inválido (inclusive nomes como `agencia.eth`, que o ethers tentaria resolver por ENS) mostra o aviso e desabilita Credenciar e Descredenciar.
- F40: a tabela de agências mostra o endereço completo com botão Copiar (a tabela rola na horizontal dentro do cartão); o painel do dono tem um seletor "Agências registradas" que preenche o endereço para credenciar ou descredenciar.
- Nenhum contrato foi alterado.

**Verificação:** `test/ErrorMessages.ts` (4 testes): todo erro das duas ABIs tem tradução; reverts reais (`NotOwner`, `NotCurrentlyAccredited`, `ClaimAlreadyExists` com o endereço do caso, `WrongState` com o estado) saem traduzidos; recusa na carteira e falha de rede distintas; `isAddress` barra `agencia.eth`. No browser local, sem transações mineradas: `agencia.eth` barrado com os botões desabilitados; o seletor preencheu o endereço da #1; credenciar a #1 de novo mostrou "Esta agência já está credenciada… (AlreadyAccredited)"; Copiar colocou o endereço completo na área de transferência; sem erros no console. `./init.sh` passou: build, typecheck, 127 testes e build do front.

**Próximo passo:** Etapa 8 — README final (F32), hospedagem (F33, D23), PR `raphael → main`; marcos de vídeo e Forms.

## 02/dez/2026 — Etapa 7, F31 exportação ClaimReview

**Feito**
- A consulta por URL (F24) mostra, para caso finalizado, o painel "ClaimReview (schema.org, JSON-LD)" com o documento e o botão "Baixar JSON-LD" (`claimreview-<hash>.jsonld`). Antes da finalização, a dApp avisa que a exportação depende dela.
- `frontend/src/lib/claim-review.js` monta o documento só com os eventos da linha do tempo e a URL canônica digitada (a URL não fica na cadeia): `itemReviewed.appearance.url` = URL canônica, `reviewRating.alternateName` = veredito final, `datePublished` = horário do bloco de `CaseFinalized`, `identifier` = contentHash e `reviewBody` com desfecho, veredito original, CID do relatório e endereço do caso. Na Sepolia, `url` aponta para o caso no Etherscan.
- Autoria: a agência que publicou; se o painel reverteu, os revisores que votaram no veredito final. Não há escala numérica de `ratingValue` (o enum não é ordinal); só o rótulo textual.
- Rótulos dos enums movidos para `frontend/src/lib/labels.js` (reexportados por `chain.js`) para o módulo rodar nos testes do Node.

**Verificação:** `test/ClaimReview.ts` (3 testes): caso mantido sem contestação (veredito, autor, URL, data e JSON válido), caso revertido (veredito do painel e autoria dos revisores) e caso não finalizado (sem export). No browser local, a consulta de um caso finalizado exibiu o JSON-LD e o download gerou `application/ld+json`; sem erros no console. `./init.sh` passou: build, typecheck, 123 testes e build do front.

**Próximo passo:** Etapa 7 — F41 e F40; depois Etapa 8.

## 02/dez/2026 — Etapa 7, F42 ações com prazo encerrado

**Feito**
- Contestar (janela de contestação) e Entrar no painel e Votar (prazo de revisão) ficam desabilitados depois do prazo, com a explicação "Prazo encerrado: ... O caso já pode ser finalizado." (D31). Dentro do prazo continuam habilitados.
- `frontend/src/lib/deadlines.js` decide com o mesmo limite do contrato (encerrado quando agora >= prazo). A página do caso usa um relógio estimado da cadeia (timestamp do último bloco, avançando segundo a segundo até o próximo bloco), que também alimenta a contagem regressiva. O contrato continua sendo a autoridade.
- Nenhum contrato foi alterado; validação só no nó local.

**Verificação:** `test/DeadlineActions.ts` (2 testes): limites exatos e caso real, em que o helper marca o prazo encerrado no mesmo instante em que o contrato reverte com `ContestationWindowClosed` e `ReviewDeadlinePassed`. No browser local, Contestar habilitado com "faltam 04:58" e desabilitado com a explicação após +5 min; Entrar no painel habilitado com "faltam 09:54" e desabilitado após +10 min; sem erros no console. `./init.sh` passou: build, typecheck, 120 testes e build do front.

**Próximo passo:** Etapa 7 — F31 (export ClaimReview), depois F41 e F40.

## 02/dez/2026 — Etapa 7, F28 contagem regressiva dos prazos

**Feito**
- Os prazos ativos de contestação e revisão agora mostram `MM:SS` e atualizam a cada segundo, ancorados no horário do último bloco recebido.
- Ao chegar a zero, o contador para e informa que o prazo encerrou. A interface é apenas informativa: o contrato continua decidindo se cada ação é válida.
- F28 foi marcada como concluída. Nenhum contrato foi alterado; a validação ocorreu somente no nó local, sem transações na Sepolia.

**Verificação:** no browser local, o prazo de contestação caiu de `05:00` para `04:58` e chegou a `00:00` após avançar 5 minutos. O prazo de revisão iniciou em `09:55` após contestar e chegou a `00:00` após avançar 10 minutos. `./init.sh` passou com normalização de CRLF apenas em cópia temporária: build, typecheck, 118 testes e build de produção do front.

**Próximo passo:** Etapa 7 — F31, exportação do veredito no formato ClaimReview.

## 02/dez/2026 — Etapa 7, F27 alertas de contestação

**Feito**
- O feed ao vivo também acompanha `VerdictContested` em casos existentes e nos submetidos enquanto a página está aberta.
- O autor conectado recebe um alerta; agências credenciadas, não envolvidas, ainda fora do painel e dentro do prazo recebem um convite. “Abrir caso” leva às ações do painel.
- Nenhum contrato foi alterado; os testes visuais e automatizados usaram somente o nó local. F27 foi marcada como concluída.

**Verificação:** dois testes de F27 cobrem alerta, convite, não elegibilidade do contestante/agência sem credenciamento, painel cheio e prazo encerrado. O teste de F25 também passou. No browser, a contestação gerou o alerta do autor e, em outra conta elegível, o convite; abrir o convite exibiu a ação “Entrar no painel”. `./init.sh` passou com normalização de CRLF apenas em cópia temporária: build, typecheck, 118 testes e build de produção do front.

**Próximo passo:** Etapa 7 — F28, contagem regressiva dos prazos.

## 02/dez/2026 — Etapa 7, F26 ranking de reputação ao vivo

**Feito**
- A tabela de agências agora assina `ReputationUpdated`; ao receber o evento, relê os dados das agências e reordena por reputação decrescente, sem recarregar a página.
- Erros de leitura e de inscrição no evento são exibidos na interface. A atualização periódica existente por bloco foi preservada.
- F26 foi marcada como concluída. Nenhum contrato foi alterado; a validação foi somente no nó local, sem transações na Sepolia.

**Verificação:** novo teste de integração finalizou um caso revertido e confirmou a reordenação pelo evento (contestante 108, revisora 103, autora 80), sem uma nova leitura manual pelo teste. No browser local, o ranking mudou na mesma página para a ordem 108, 103, 100, 100, 80. `./init.sh` passou com normalização de CRLF apenas em cópia temporária: build, typecheck, 116 testes e build de produção do front.

**Próximo passo:** Etapa 7 — F27, alertas de contestação e convocação do painel.

## 02/dez/2026 — Etapa 7, F25 feed ao vivo

**Feito**
- Adicionado feed público que escuta `ClaimSubmitted` no Hub e `VerdictPublished` nos ClaimCase existentes e nos que forem submetidos enquanto a página estiver aberta.
- O feed deduplica e ordena os eventos mais recentes, exibe até 20 por sessão e remove os listeners ao trocar de rede/provider ou desmontar o componente. Não carrega histórico ao abrir/recarregar a página.
- F25 foi marcada como concluída. A implementação e a validação foram somente no nó local; nenhuma transação foi enviada à Sepolia.

**Verificação:** teste de integração confirmou veredito em caso já existente e sequência de submissão + veredito em caso novo. No browser, a checagem e o veredito apareceram no feed sem recarregar (URL permaneceu igual). `./init.sh` passou com normalização de CRLF apenas em arquivo temporário: build, typecheck, 115 testes e build de produção do front.

**Próximo passo:** Etapa 7 — F26, ranking de reputação atualizado ao vivo.

## 02/dez/2026 — Etapa 7, F24 consulta pública por URL

**Feito**
- A consulta por URL agora usa a URL canônica e seu `contentHash` para reconstruir a linha do tempo de `ClaimSubmitted`, veredito, contestação, painel, votos, finalização e liquidação da caução, ordenada por bloco e índice do log.
- A leitura pública na Sepolia não exige MetaMask; ao validar no nó local conectado, a dApp usa o provider local. Nenhum contrato foi alterado.
- O script de deploy grava o bloco de criação do Hub em `frontend/src/contracts/deployment-blocks.json`. As buscas respeitam o limite de 50 mil blocos do RPC e iniciam nesse bloco.
- F24 foi marcada como concluída. A decisão D32 mantém o RPC público como única fonte, sem adicionar Blockscout ou outro indexador; o histórico antigo pode não estar disponível por causa da poda do provedor.

**Verificação:** teste manual no browser em nó local exibiu a sequência completa de um caso de teste; 3 testes de F24 passaram, incluindo a divisão de consultas quando há mais de 50 mil blocos. No RPC da Sepolia, a busca de logs a partir do bloco de deploy `12259139` respondeu corretamente para uma URL sem caso (0 eventos); nenhum caso ou transação de teste foi criado na Sepolia. `npx hardhat build`, `npx tsc --noEmit`, os 114 testes e a build de produção do front passaram; `git diff --check` sem erros.

**Próximo passo:** Etapa 7 — F25, feed ao vivo de novas checagens e vereditos.

## 02/dez/2026 — Etapa 6, deploy e validação na Sepolia

**Feito**
- FactCheckHub implantado na Sepolia (chain ID `11155111`) em `0x0bb3E1Debd49E0337c4125605A58fb2F013f3f4c`, com a configuração da demo: 5 minutos para contestação, 10 para revisão, caução mínima de `0.001 ETH`, painel de 1 e quórum de 1.
- Três agências credenciadas; `scripts/accredit.ts` confirmou o estado com `isAccredited`.
- README atualizado com o endereço público, link do Etherscan e os comandos reais de deploy e credenciamento.
- MetaMask validado: endereço sem papel, agência credenciada e conta dona reconhecidos; na rede sem Hub (chain ID `59144`), a dApp exibiu o aviso esperado. O botão de avanço de tempo não aparece na Sepolia.
- F22, F23 e F37 concluídas após as verificações da implantação, da carteira e da rede.

**Verificação:** leitura somente pelo RPC da Sepolia confirmou chain ID `11155111` e `config()` (`300`, `600`, `1000000000000000`, painel `1`, quórum `1`); a credenciação terminou com três agências verificadas. A bancada exibiu zero casos e três agências, estado esperado para o Hub recém-implantado, e distinguiu corretamente os papéis e a rede sem Hub. `npx hardhat build`, `npx tsc --noEmit`, os 111 testes e a build de produção do front passaram.

**Próximo passo:** Etapa 7 — completar a dApp (F24–F28, F31 e F40–F42), usando este endereço do Hub na Sepolia.

## 02/dez/2026 — Etapa V concluída e ClaimCase congelado

**Feito**
- A dupla confirmou a execução do roteiro C1–C11, a leitura cruzada dos contratos e a decisão de
  congelar o ClaimCase (F19). As lacunas de C12 foram triadas: D29 mantém os eventos atuais, D30
  adia a variação de reputação por alegação e D31 direciona as ações com prazo encerrado para uma
  melhoria de interface na Etapa 7.
- A ocorrência de `ContestationWindowClosed` não foi reproduzida e não foi tratada como defeito
  confirmado nem como mudança pendente do contrato.
- F39 e F19 foram marcadas como concluídas. F40–F42 permanecem pendentes para a Etapa 7.

**Verificação:** `./init.sh` passou: build do Hardhat, typecheck, 111 testes e build de produção do
front. Como o checkout estava com CRLF incompatível com Bash, as quebras de linha foram normalizadas
temporariamente apenas durante a execução e restauradas em seguida; nenhum ajuste funcional foi
feito.

**Próximo passo:** Etapa 6 — deploy na Sepolia e conferência de F22. Testar também a MetaMask e a
ausência do botão de avanço de tempo fora do nó local (F23/F37); depois, seguir para a Etapa 7.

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
