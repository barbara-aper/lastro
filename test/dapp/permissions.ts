import { expect } from "chai";
import { network } from "hardhat";
import { caseActions } from "../../frontend/src/lib/permissions.js";
import { DEFAULT_CONFIG, deployHub, Verdict } from "../helpers/fixtures.js";

// Acoes conforme o papel (D34): em cada etapa do caso, a dApp habilita a acao para uma conta
// exatamente quando o contrato aceitaria a transacao dessa conta (conferido com staticCall).
const { ethers } = await network.create();

describe("dApp · ações conforme o papel da conta", function () {
  it("habilita cada ação só para quem o contrato aceita, com o motivo para os demais", async function () {
    const { hub, others } = await deployHub(ethers, DEFAULT_CONFIG);
    const [author, contestant, r1, r2, r3, outsider] = others;
    for (const agency of [author, contestant, r1, r2, r3]) await hub.accreditAgency(agency.address);
    const hash = ethers.id("https://exemplo.com/papeis");
    await hub.connect(author).submitClaim(hash, "snapshot-cid");
    const claim = await ethers.getContractAt("ClaimCase", await hub.caseOf(hash));
    const accounts = [author, contestant, r1, r2, r3, outsider];

    async function actionsFor(account: (typeof accounts)[number]) {
      const s = await claim.getSummary();
      const panel = await claim.getPanel();
      return caseActions({
        state: Number(s.state),
        account: account.address,
        author: s.author,
        contestant: s.contestant,
        panel,
        votes: await Promise.all(panel.map((r) => claim.voteOf(r))),
        panelSize: DEFAULT_CONFIG.panelSize,
        accredited: await hub.isAccredited(account.address),
        closed: { contest: false, review: false },
        canFinalize: await claim.canFinalize(),
        credits: await claim.credits(account.address),
      });
    }

    async function accepts(call: Promise<unknown>) {
      try {
        await call;
        return true;
      } catch {
        return false;
      }
    }

    type Key = "publish" | "contest" | "joinPanel" | "vote";
    async function expectMatchesContract(key: Key, call: (a: (typeof accounts)[number]) => Promise<unknown>) {
      for (const account of accounts) {
        const shown = (await actionsFor(account))[key];
        expect(shown.show, `${key} visível`).to.equal(true);
        expect(shown.enabled, `${key} para ${account.address}`).to.equal(await accepts(call(account)));
        if (!shown.enabled) expect(shown.reason, `${key} sem motivo`).to.not.equal("");
      }
    }

    await expectMatchesContract("publish", (a) => claim.connect(a).publishVerdict.staticCall(Verdict.True, "relatorio-cid"));
    await claim.connect(author).publishVerdict(Verdict.True, "relatorio-cid");

    await expectMatchesContract("contest", (a) =>
      claim.connect(a).contest.staticCall("justificativa-cid", { value: DEFAULT_CONFIG.minStake })
    );
    expect((await actionsFor(author)).contest.reason).to.contain("Você publicou este veredito");
    await claim.connect(contestant).contest("justificativa-cid", { value: DEFAULT_CONFIG.minStake });

    await expectMatchesContract("joinPanel", (a) => claim.connect(a).joinPanel.staticCall());
    await claim.connect(r1).joinPanel();
    await expectMatchesContract("joinPanel", (a) => claim.connect(a).joinPanel.staticCall());
    await claim.connect(r2).joinPanel();
    await claim.connect(r3).joinPanel();

    await expectMatchesContract("vote", (a) => claim.connect(a).castVote.staticCall(Verdict.False));
    await claim.connect(r1).castVote(Verdict.False);
    await expectMatchesContract("vote", (a) => claim.connect(a).castVote.staticCall(Verdict.False));
    expect((await actionsFor(r1)).vote.reason).to.contain("Você já votou (Falso)");
  });
});
