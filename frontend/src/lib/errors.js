// Mensagens em portugues para os erros da dApp (F41): erros customizados dos dois contratos
// (causa + acao esperada), recusa na carteira e falha de rede, cada um com texto proprio.
// Modulo puro: quem decodifica o revert (pela ABI) e chain.js, que chama explainError.
import { CONTEST_CLOSED, REVIEW_CLOSED } from "./deadlines.js";
import { STATES } from "./labels.js";

/// Frase de cada erro customizado do FactCheckHub e do ClaimCase. Recebe os argumentos do erro.
export const CONTRACT_ERRORS = {
  // FactCheckHub
  NotOwner: () => "Só o dono do Hub pode fazer isso. Conecte a conta dona para credenciar, descredenciar ou alterar a configuração.",
  NotAccreditedAgency: () => "Só agências credenciadas podem submeter alegações. Peça o credenciamento ao dono do Hub.",
  ZeroAddress: () => "O endereço zero não é permitido. Informe o endereço de uma conta real.",
  AlreadyAccredited: () => "Esta agência já está credenciada; não é preciso credenciá-la de novo.",
  NotCurrentlyAccredited: () => "Esta conta não está credenciada agora, então não há o que descredenciar.",
  InvalidConfig: () =>
    "Configuração inválida: prazos e painel precisam ser maiores que zero, e o quórum precisa estar entre 1 e o tamanho do painel.",
  InvalidContentHash: () => "Hash do conteúdo inválido. Informe a URL do conteúdo checado.",
  EmptySnapshotCid: () => "Informe o CID do snapshot do conteúdo antes de submeter.",
  ClaimAlreadyExists: (existingCase) =>
    `Já existe um caso para esta URL (${existingCase}). Consulte o caso existente em vez de submeter de novo.`,
  ClaimNotFound: () => "Não existe caso para esta URL.",
  CaseNotFinalizable: () => "O caso ainda não pode ser finalizado: aguarde o fim do prazo atual ou o quórum de votos.",
  // ClaimCase
  NotHub: () => "Só o Hub pode chamar esta função do caso. Use a ação correspondente no Hub.",
  NotAuthor: () => "Só a agência autora do caso pode publicar o veredito. Conecte a conta autora.",
  AuthorNotAllowed: () =>
    "A agência autora e a contestante não podem fazer isso neste caso (contestar o próprio veredito ou revisar o caso). Use outra agência.",
  NotAccredited: () => "Esta conta não é uma agência credenciada. Peça o credenciamento ao dono do Hub.",
  NotPanelMember: () => "Só quem entrou no painel pode votar. Entre no painel antes de votar.",
  WrongState: (actual) =>
    `Ação indisponível no estado atual do caso (${STATES[Number(actual)] ?? actual}). Atualize a página e use as ações mostradas.`,
  ContestationWindowClosed: () => CONTEST_CLOSED,
  ReviewDeadlinePassed: () => REVIEW_CLOSED,
  InsufficientStake: () => "Caução insuficiente. Envie pelo menos a caução mínima da configuração.",
  InvalidVerdict: () => "Escolha um veredito válido.",
  EmptyCid: () => "Informe o CID (IPFS) do documento antes de enviar.",
  AlreadyInPanel: () => "Esta agência já está no painel deste caso.",
  PanelIsFull: () => "O painel já está completo. Aguarde os votos ou o fim do prazo de revisão.",
  AlreadyVoted: () => "Esta agência já votou neste caso; o voto não pode ser alterado.",
  CannotFinalizeYet: () => "O caso ainda não pode ser finalizado: aguarde o fim do prazo atual ou o quórum de votos.",
  AlreadySettled: () => "A caução deste caso já foi liquidada.",
  NothingToWithdraw: () => "Esta conta não tem saldo a sacar neste caso.",
  TransferFailed: () => "O envio de ETH para esta conta falhou. Tente sacar com outra carteira.",
  ReentrantWithdrawal: () => "Saque recusado: tentativa de saque reentrante.",
};

const NETWORK_CODES = new Set(["NETWORK_ERROR", "SERVER_ERROR", "TIMEOUT"]);

/// Mensagem legivel para um erro de transacao ou leitura.
/// `revert` e o erro customizado ja decodificado ({ name, args }), ou null.
export function explainError(err, revert) {
  if (revert) {
    const message = CONTRACT_ERRORS[revert.name];
    const args = [...(revert.args ?? [])];
    return message ? `${message(...args)} (${revert.name})` : `O contrato recusou a operação: ${revert.name}(${args.join(", ")}).`;
  }
  if (err?.code === "ACTION_REJECTED" || err?.info?.error?.code === 4001) {
    return "Transação recusada na carteira. Nada foi enviado à rede.";
  }
  const text = String(err?.shortMessage ?? err?.message ?? err);
  if (NETWORK_CODES.has(err?.code) || /failed to fetch|ECONNREFUSED|network|could not detect network/i.test(text)) {
    return "Falha de rede: não foi possível falar com o nó/RPC. Verifique a conexão e se a rede da carteira está certa, e tente de novo.";
  }
  if (err?.code === "INSUFFICIENT_FUNDS" || /insufficient funds/i.test(text)) {
    return "Saldo insuficiente para pagar o gás (e a caução, se houver). Coloque ETH nesta conta.";
  }
  return text;
}
