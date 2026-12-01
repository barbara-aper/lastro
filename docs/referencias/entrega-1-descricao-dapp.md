# Entrega 1 — Descrição geral da DApp (texto enviado pela dupla)

> Transcrição das respostas enviadas no formulário da Entrega 1 (prazo 10/nov). É o que a dupla
> **prometeu** à professora: a dApp final deve cumprir o que está aqui. O mapeamento de cada
> promessa para uma feature está em [`feature_list.json`](../../feature_list.json).

## Domínio da aplicação e problema que a DApp resolve

Checagem de fatos (fact-checking) jornalística.

Hoje as checagens são publicadas por agências especializadas em seus próprios sites, e isso gera três problemas:

- não há garantia pública de que um veredito não foi alterado ou removido depois de publicado, nem prova independente de quando foi emitido;
- não existe um histórico consolidado e verificável dos acertos e revisões de cada agência;
- o conteúdo checado (posts, vídeos, matérias) é frequentemente apagado ou editado, o que dificulta provar o que exatamente foi verificado.

O Lastro é um registro público e auditável de checagens, implantado na Sepolia. O fluxo funciona assim:

1. Agências credenciadas publicam vereditos (verdadeiro, falso, enganoso, fora de contexto ou insustentável). Cada veredito fica vinculado ao hash/CID no IPFS do snapshot do conteúdo checado e do relatório da checagem.
2. Cada veredito passa por uma janela de contestação, na qual outra agência pode contestá-lo depositando uma caução.
3. Um caso contestado é revisado por um painel de agências não envolvidas.
4. O resultado atualiza a reputação on-chain das agências e define se a caução é devolvida ou perdida.

Qualquer pessoa pode consultar, pela URL do conteúdo, o histórico completo de checagens de uma alegação. A interface também exporta o veredito no formato ClaimReview (schema.org), padrão já consumido por buscadores e plataformas.

A blockchain garante imutabilidade, anterioridade, autoria e prestação de contas das checagens. Por questões de privacidade e LGPD, nenhum texto ou dado pessoal é gravado on-chain, apenas hashes e CIDs.

## Como (para que) será usado o conceito de Contract Factory

O contrato principal (FactCheckHub) funciona como factory. Para cada alegação submetida, ele cria um contrato ClaimCase, que encapsula todo o ciclo de vida daquela checagem:

- estado (Aberto, Publicado, Contestado, Em Revisão, Finalizado);
- veredito e CIDs das evidências;
- prazos de contestação e revisão;
- caução e votos do painel.

O Hub interage com os contratos que cria:

- consulta os casos existentes para impedir duplicidade de alegações;
- chama `finalize()` no ClaimCase ao fim do prazo de contestação ou revisão;
- lê o resultado final para atualizar a reputação das agências e liquidar a caução.

## Como (para que) será usado o conceito de Events

Os contratos emitem eventos em cada transição relevante, alguns exemplos são:

- `AgencyAccredited` / `AgencyRevoked`
- `ClaimSubmitted` (caso, endereço do contrato, hash do conteúdo, autor)
- `VerdictPublished` (caso, agência, veredito, CID do relatório)
- `VerdictContested` (caso, contestante, caução, CID da justificativa)
- `ReviewVoteCast` (caso, agência, voto)
- `CaseFinalized` (caso, veredito final, veredito mantido ou revertido)
- `ReputationUpdated` (agência, nova pontuação)

A interface usa esses eventos de duas formas.

Em tempo real, por meio de listeners ethers.js:

- feed ao vivo de novas checagens e vereditos;
- notificação à agência quando um veredito dela é contestado;
- convocação das agências do painel para votar;
- contagem regressiva do prazo de contestação a partir da publicação;
- atualização automática do ranking de reputação.

Como fonte de histórico, consultando logs passados indexados pelo hash do conteúdo:

- a página de consulta por URL reconstrói a linha do tempo completa de uma alegação (submissão, veredito, contestação, votos e resultado) sem precisar armazenar esse histórico no estado dos contratos.
