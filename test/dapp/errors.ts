import { expect } from "chai";
import { network } from "hardhat";
import { Interface } from "ethers";
import { CONTRACT_ERRORS, explainError } from "../../frontend/src/lib/errors.js";
import { deployHub } from "../helpers/fixtures.js";

// Mensagens de erro em portugues (F41), pelo mesmo caminho da dApp: decodificar o revert pela
// ABI dos dois contratos e traduzir.
const { ethers } = await network.create();

async function contractErrors() {
  const fragments = [
    ...(await ethers.getContractFactory("FactCheckHub")).interface.fragments,
    ...(await ethers.getContractFactory("ClaimCase")).interface.fragments,
  ].filter((f) => f.type === "error");
  return new Interface(fragments);
}

async function messageOf(call: Promise<unknown>, errors: Interface) {
  try {
    await call;
  } catch (err: any) {
    const data = err?.data ?? err?.info?.error?.data;
    return explainError(err, err?.revert ?? (typeof data === "string" ? errors.parseError(data) : null));
  }
  throw new Error("a chamada deveria ter revertido");
}

describe("dApp · mensagens de erro", function () {
  it("todo erro customizado do Hub e do ClaimCase tem frase em português", async function () {
    const names: string[] = [];
    (await contractErrors()).forEachError((e) => names.push(e.name));
    expect(names).to.have.length.greaterThan(20);
    expect(names.filter((name) => !(name in CONTRACT_ERRORS))).to.deep.equal([]);
  });

  it("traduz reverts reais com causa, ação esperada e o nome do erro", async function () {
    const errors = await contractErrors();
    const { hub, others } = await deployHub(ethers);
    const [agency, stranger, reviewer] = others;

    expect(await messageOf(hub.connect(stranger).accreditAgency(agency.address), errors)).to.equal(
      "Só o dono do Hub pode fazer isso. Conecte a conta dona para credenciar, descredenciar ou alterar a configuração. (NotOwner)"
    );

    await hub.accreditAgency(agency.address);
    await hub.accreditAgency(reviewer.address);
    const hash = ethers.id("https://exemplo.com/erros");
    await hub.connect(agency).submitClaim(hash, "snapshot-cid");
    const existing = await hub.caseOf(hash);
    expect(await messageOf(hub.connect(agency).submitClaim(hash, "snapshot-cid"), errors))
      .to.contain(existing)
      .and.contain("(ClaimAlreadyExists)");

    const claim = await ethers.getContractAt("ClaimCase", existing);
    expect(await messageOf(claim.connect(reviewer).joinPanel(), errors))
      .to.contain("estado atual do caso (Aberto)")
      .and.contain("(WrongState)");
  });

  it("recusa na carteira e falha de rede têm mensagens próprias", function () {
    expect(explainError({ code: "ACTION_REJECTED" }, null)).to.equal(
      "Transação recusada na carteira. Nada foi enviado à rede."
    );
    const rede = explainError({ code: "NETWORK_ERROR" }, null);
    expect(rede).to.match(/^Falha de rede/);
    expect(explainError(new TypeError("Failed to fetch"), null)).to.equal(rede);
  });
});
