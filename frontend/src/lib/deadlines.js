// Prazos das acoes do caso (D31): a interface desabilita a acao cujo prazo ja passou, com a
// mesma comparacao do contrato (encerrado quando agora >= prazo). O relogio da interface pode
// estar atrasado em relacao ao proximo bloco, entao o contrato continua sendo a autoridade.
// Estados de contracts/Types.sol usados aqui (mesmos valores de State em chain.js, que nao e
// importado para o modulo rodar nos testes do Node).
const PUBLISHED = 1;
const CONTESTED = 2;
const IN_REVIEW = 3;

export const CONTEST_CLOSED = "Prazo encerrado: a janela de contestação terminou. O caso já pode ser finalizado.";
export const REVIEW_CLOSED = "Prazo encerrado: o prazo de revisão terminou. O caso já pode ser finalizado.";

/// Quais prazos ja encerraram no estado atual. `now`, `contestationEndsAt` e `reviewDeadline`
/// em segundos (number ou bigint).
export function closedDeadlines({ state, contestationEndsAt, reviewDeadline, now }) {
  const t = Number(now);
  const contestEnd = Number(contestationEndsAt);
  const reviewEnd = Number(reviewDeadline);
  return {
    contest: state === PUBLISHED && contestEnd > 0 && t >= contestEnd,
    review: (state === CONTESTED || state === IN_REVIEW) && reviewEnd > 0 && t >= reviewEnd,
  };
}
