// Mensagens em portugues para os erros da dApp (F41): erros customizados dos dois contratos
// (causa + acao esperada), recusa na carteira e falha de rede, cada um com texto proprio.
// A tela nao mostra nomes de erro nem texto tecnico (D34): o nome do erro e o erro original
// vao para o console (chain.js), e o que nao for reconhecido vira uma mensagem generica.
// Modulo puro: quem decodifica o revert (pela ABI) e chain.js, que chama explainError.
import { CONTEST_CLOSED, REVIEW_CLOSED } from "./deadlines.js";
import { STATES } from "./labels.js";

/// Frase de cada erro customizado do FactCheckHub e do ClaimCase. Recebe os argumentos do erro.
export const CONTRACT_ERRORS = {
  // FactCheckHub
  NotOwner: () => "Só a administração do Lastro pode fazer isso. Conecte a conta administradora para credenciar, descredenciar ou alterar a configuração.",
  NotAccreditedAgency: () => "Só agências credenciadas podem submeter alegações. Peça o credenciamento à administração do Lastro.",
  ZeroAddress: () => "Este endereço não é válido para uma agência. Informe o endereço de uma conta real.",
  AlreadyAccredited: () => "Esta agência já está credenciada; não é preciso credenciá-la de novo.",
  NotCurrentlyAccredited: () => "Esta conta não está credenciada agora, então não há o que descredenciar.",
  InvalidConfig: () =>
    "Configuração inválida: prazos e painel precisam ser maiores que zero, e o quórum precisa estar entre 1 e o tamanho do painel.",
  InvalidContentHash: () => "Hash do conteúdo inválido. Informe a URL do conteúdo checado.",
  EmptySnapshotCid: () => "Informe o identificador (CID no IPFS) do snapshot do conteúdo antes de submeter.",
  ClaimAlreadyExists: () => "Já existe um caso para esta URL. Abra o caso existente em vez de submeter de novo.",
  ClaimNotFound: () => "Não existe caso para esta URL.",
  CaseNotFinalizable: () => "O caso ainda não pode ser finalizado: aguarde o fim do prazo atual ou o quórum de votos.",
  // ClaimCase
  NotHub: () => "Esta operação é feita automaticamente pelo sistema e não pode ser chamada diretamente.",
  NotAuthor: () => "Só a agência autora do caso pode publicar o veredito. Conecte a conta autora.",
  AuthorNotAllowed: () =>
    "A agência autora e a contestante não podem fazer isso neste caso (contestar o próprio veredito ou revisar o caso). Use outra agência.",
  NotAccredited: () => "Esta conta não é uma agência credenciada. Peça o credenciamento à administração do Lastro.",
  NotPanelMember: () => "Só quem entrou no painel pode votar. Entre no painel antes de votar.",
  WrongState: (actual) =>
    `Esta ação não está disponível agora: o caso está na etapa "${STATES[Number(actual)] ?? actual}". Use as ações mostradas na página do caso.`,
  ContestationWindowClosed: () => CONTEST_CLOSED,
  ReviewDeadlinePassed: () => REVIEW_CLOSED,
  InsufficientStake: () => "Caução insuficiente. Envie pelo menos a caução mínima da configuração.",
  InvalidVerdict: () => "Escolha um veredito válido.",
  EmptyCid: () => "Informe o identificador (CID no IPFS) do documento antes de enviar.",
  AlreadyInPanel: () => "Esta agência já está no painel deste caso.",
  PanelIsFull: () => "O painel já está completo. Aguarde os votos ou o fim do prazo de revisão.",
  AlreadyVoted: () => "Esta agência já votou neste caso; o voto não pode ser alterado.",
  CannotFinalizeYet: () => "O caso ainda não pode ser finalizado: aguarde o fim do prazo atual ou o quórum de votos.",
  AlreadySettled: () => "A caução deste caso já foi liquidada.",
  NothingToWithdraw: () => "Esta conta não tem saldo a sacar neste caso.",
  TransferFailed: () => "O envio de ETH para esta conta falhou. Tente sacar com outra carteira.",
  ReentrantWithdrawal: () => "Já existe um saque em andamento para esta conta. Aguarde a conclusão.",
};

const NETWORK_CODES = new Set(["NETWORK_ERROR", "SERVER_ERROR", "TIMEOUT"]);

export const GENERIC_ERROR = "Não foi possível concluir a operação. Tente novamente em instantes.";
export const CONTRACT_REJECTED = "A operação foi recusada pelas regras do Lastro. Confira os dados e tente de novo.";

/// Mensagem legivel para um erro de transacao ou leitura.
/// `revert` e o erro customizado ja decodificado ({ name, args }), ou null.
/// Erros criados pela propria dApp com `userMessage` passam como estao.
export function explainError(err, revert) {
  if (revert) {
    const message = CONTRACT_ERRORS[revert.name];
    return message ? message(...(revert.args ?? [])) : CONTRACT_REJECTED;
  }
  if (err?.userMessage) return err.userMessage;
  if (err?.code === "ACTION_REJECTED" || err?.info?.error?.code === 4001) {
    return "Transação recusada na carteira. Nada foi enviado à rede.";
  }
  const text = String(err?.shortMessage ?? err?.message ?? err);
  if (NETWORK_CODES.has(err?.code) || /failed to fetch|ECONNREFUSED|network|could not detect network/i.test(text)) {
    return "Não foi possível conectar à rede. Verifique sua conexão e se a carteira está na rede certa, e tente de novo.";
  }
  if (err?.code === "INSUFFICIENT_FUNDS" || /insufficient funds/i.test(text)) {
    return "Saldo insuficiente para pagar a taxa da rede (e a caução, se houver). Coloque ETH nesta conta.";
  }
  if (err?.code === "CALL_EXCEPTION") return CONTRACT_REJECTED;
  return GENERIC_ERROR;
}
