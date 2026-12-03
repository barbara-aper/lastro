import { caseContract, State } from "./chain.js";

export async function getContestAlert({ hub, provider, account, event }) {
  if (!event.claimCase || !event.contestant) {
    throw new Error("O evento de contestação está incompleto.");
  }

  const claim = caseContract(event.claimCase, provider);
  const author = await claim.author();
  const details = {
    id: event.id,
    claimCase: event.claimCase,
    contentHash: event.contentHash,
    contestant: event.contestant,
  };

  if (author.toLowerCase() === account.toLowerCase()) {
    return { ...details, type: "author" };
  }

  const [accredited, state, panel, config, reviewDeadline, block] = await Promise.all([
    hub.isAccredited(account),
    claim.state(),
    claim.getPanel(),
    claim.config(),
    claim.reviewDeadline(),
    provider.getBlock("latest"),
  ]);
  if (!block) throw new Error("Não foi possível ler o bloco atual da rede.");

  const alreadyJoined = panel.some((member) => member.toLowerCase() === account.toLowerCase());
  const stillOpen = BigInt(state) === BigInt(State.Contested) && block.timestamp < reviewDeadline;
  const panelHasSpace = BigInt(panel.length) < config.panelSize;
  const isInvolved = event.contestant.toLowerCase() === account.toLowerCase();

  if (!accredited || !stillOpen || !panelHasSpace || alreadyJoined || isInvolved) return null;
  return { ...details, type: "panel" };
}
