// Acoes do caso conforme o papel da conta conectada (D34): a interface so habilita o que o
// contrato aceitaria e explica o motivo do que esta indisponivel, em vez de deixar a transacao
// reverter. As regras repetem os modifiers do ClaimCase.sol; o contrato continua sendo a
// autoridade (o relogio da interface pode estar atrasado).
// Estados de contracts/Types.sol (mesmos valores de State em chain.js, que nao e importado
// para o modulo rodar nos testes do Node).
import { CONTEST_CLOSED, REVIEW_CLOSED } from "./deadlines.js";
import { VERDICTS } from "./labels.js";

const OPEN = 0;
const PUBLISHED = 1;
const CONTESTED = 2;
const IN_REVIEW = 3;
const FINALIZED = 4;

const same = (a, b) => Boolean(a && b) && a.toLowerCase() === b.toLowerCase();
const action = (show, reason = "") => ({ show, enabled: show && !reason, reason });

/// Para cada acao: { show, enabled, reason }. `reason` vem preenchido quando a acao aparece
/// mas a conta nao pode executa-la agora.
/// - panel: enderecos do painel; votes: voto de cada membro, na mesma ordem (0 = nao votou).
/// - closed: resultado de closedDeadlines; credits: saldo a sacar da conta (bigint).
export function caseActions({ state, account, author, contestant, panel, votes, panelSize, accredited, closed, canFinalize, credits }) {
  const isAuthor = same(account, author);
  const isContestant = same(account, contestant);
  const panelIndex = panel.findIndex((member) => same(member, account));
  const inPanel = panelIndex >= 0;
  const myVote = inPanel ? Number(votes[panelIndex]) : 0;

  return {
    publish: action(
      state === OPEN,
      !isAuthor
        ? "Só a agência que submeteu a alegação publica o veredito."
        : !accredited
          ? "Sua agência foi descredenciada e não pode mais publicar o veredito."
          : "",
    ),
    contest: action(
      state === PUBLISHED,
      closed.contest
        ? CONTEST_CLOSED
        : isAuthor
          ? "Você publicou este veredito; só outra agência pode contestá-lo."
          : !accredited
            ? "Só agências credenciadas podem contestar um veredito."
            : "",
    ),
    joinPanel: action(
      state === CONTESTED,
      closed.review
        ? REVIEW_CLOSED
        : isAuthor
          ? "Você publicou este veredito e não pode revisá-lo."
          : isContestant
            ? "Você contestou este veredito e não pode revisá-lo."
            : inPanel
              ? "Você já está no painel. A votação abre quando o painel estiver completo."
              : panel.length >= Number(panelSize)
                ? "O painel já está completo."
                : !accredited
                  ? "Só agências credenciadas podem participar do painel de revisão."
                  : "",
    ),
    vote: action(
      state === IN_REVIEW,
      closed.review
        ? REVIEW_CLOSED
        : !inPanel
          ? "Só as agências do painel de revisão votam neste caso."
          : myVote
            ? `Você já votou (${VERDICTS[myVote]}). O voto não pode ser alterado.`
            : !accredited
              ? "Sua agência foi descredenciada e não pode mais votar."
              : "",
    ),
    finalize: action(Boolean(canFinalize)),
    withdraw: action(credits > 0n),
  };
}

/// Frase curta sobre o que o caso espera agora, para qualquer visitante.
export function nextStep({ state, panel, panelSize, votesCast, minVotes, canFinalize }) {
  if (canFinalize) return "Prazo ou quórum atingido: qualquer conta pode finalizar o caso.";
  switch (state) {
    case OPEN:
      return "Aguardando a agência autora publicar o veredito.";
    case PUBLISHED:
      return "Veredito publicado. Outras agências credenciadas podem contestá-lo até o fim da janela de contestação.";
    case CONTESTED:
      return `Veredito contestado. Aguardando agências para o painel de revisão (${panel.length} de ${panelSize}).`;
    case IN_REVIEW:
      return `Painel completo. Aguardando os votos (${votesCast} de ${minVotes} necessários).`;
    case FINALIZED:
      return "Caso encerrado.";
    default:
      return "";
  }
}
