import { expect } from "chai";
import { network } from "hardhat";
import { closedDeadlines } from "../frontend/src/lib/deadlines.js";
import { deployHub } from "./helpers/fixtures.js";

const { ethers, networkHelpers } = await network.create();
const CONFIG = {
  contestationWindow: 300n,
  reviewWindow: 600n,
  minStake: 10n ** 15n,
  panelSize: 1n,
  minVotes: 1n,
};

/// Le o caso e o relogio da cadeia como a pagina do caso faz.
async function closedNow(claim: any) {
  const s = await claim.getSummary();
  const now = (await ethers.provider.getBlock("latest"))!.timestamp;
  return closedDeadlines({
    state: Number(s.state),
    contestationEndsAt: s.contestationEndsAt,
    reviewDeadline: s.reviewDeadline,
    now,
  });
}

describe("Ações com prazo encerrado (F42)", function () {
  it("usa o mesmo limite do contrato: encerrado quando agora >= prazo", function () {
    const base = { contestationEndsAt: 1_000n, reviewDeadline: 2_000n };
    expect(closedDeadlines({ ...base, state: 1, now: 999 }).contest).to.equal(false);
    expect(closedDeadlines({ ...base, state: 1, now: 1_000 }).contest).to.equal(true);
    expect(closedDeadlines({ ...base, state: 2, now: 1_999 }).review).to.equal(false);
    expect(closedDeadlines({ ...base, state: 2, now: 2_000 }).review).to.equal(true);
    expect(closedDeadlines({ ...base, state: 3, now: 2_000 }).review).to.equal(true);
    // Fora do estado da acao, nada e marcado como encerrado.
    expect(closedDeadlines({ ...base, state: 4, now: 9_999 })).to.deep.equal({ contest: false, review: false });
    expect(closedDeadlines({ state: 0, contestationEndsAt: 0n, reviewDeadline: 0n, now: 9_999 })).to.deep.equal({
      contest: false,
      review: false,
    });
  });

  it("acompanha o caso real: habilitado dentro do prazo, encerrado depois, e o contrato concorda", async function () {
    const { hub, others } = await deployHub(ethers, CONFIG);
    const [author, contestant, reviewer] = others;
    for (const agency of [author, contestant, reviewer]) await hub.accreditAgency(agency.address);

    const hash = ethers.id("https://exemplo.com/prazos");
    await hub.connect(author).submitClaim(hash, "snapshot");
    const claim = await ethers.getContractAt("ClaimCase", await hub.caseOf(hash));
    await claim.connect(author).publishVerdict(1n, "relatorio");

    // Contestacao: aberta dentro da janela, encerrada depois dela (e o contrato reverte).
    expect((await closedNow(claim)).contest).to.equal(false);
    const snapshot = await networkHelpers.takeSnapshot();
    await networkHelpers.time.increase(CONFIG.contestationWindow);
    expect((await closedNow(claim)).contest).to.equal(true);
    await expect(
      claim.connect(contestant).contest("justificativa", { value: CONFIG.minStake }),
    ).to.be.revertedWithCustomError(claim, "ContestationWindowClosed");
    await snapshot.restore();

    // Revisao: Entrar no painel e Votar abertos dentro do prazo, encerrados depois.
    await claim.connect(contestant).contest("justificativa", { value: CONFIG.minStake });
    expect((await closedNow(claim)).review).to.equal(false);
    await claim.connect(reviewer).joinPanel();
    expect((await closedNow(claim)).review).to.equal(false);
    await networkHelpers.time.increase(CONFIG.reviewWindow);
    expect((await closedNow(claim)).review).to.equal(true);
    await expect(claim.connect(reviewer).castVote(2n)).to.be.revertedWithCustomError(claim, "ReviewDeadlinePassed");
  });
});
