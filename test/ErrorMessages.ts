import { expect } from "chai";
import { network } from "hardhat";
import { Interface, isAddress } from "ethers";
import { CONTRACT_ERRORS, explainError } from "../frontend/src/lib/errors.js";
import { deployHub } from "./helpers/fixtures.js";

const { ethers } = await network.create();

/// Mesmo caminho da dApp: decodifica o revert pela ABI dos dois contratos e traduz.
async function messageOf(promise: Promise<unknown>, errors: Interface) {
  try {
    await promise;
  } catch (err: any) {
    const data = err?.data ?? err?.info?.error?.data;
    return explainError(err, err?.revert ?? (typeof data === "string" ? errors.parseError(data) : null));
  }
  throw new Error("a chamada deveria ter revertido");
}

describe("Mensagens de erro (F41)", function () {
  it("todo erro customizado do Hub e do ClaimCase tem frase em português", async function () {
    const hub = await ethers.getContractFactory("FactCheckHub");
    const claim = await ethers.getContractFactory("ClaimCase");
    const names = [...hub.interface.fragments, ...claim.interface.fragments]
      .filter((f) => f.type === "error")
      .map((f: any) => f.name);
    expect(names.length).to.be.greaterThan(20);
    expect(names.filter((name) => !(name in CONTRACT_ERRORS))).to.deep.equal([]);
  });

  it("traduz reverts reais com causa, ação e o nome do erro", async function () {
    const { hub, others } = await deployHub(ethers);
    const [agency, stranger, reviewer] = others;
    const errors = new Interface([
      ...(await ethers.getContractFactory("FactCheckHub")).interface.fragments,
      ...(await ethers.getContractFactory("ClaimCase")).interface.fragments,
    ].filter((f) => f.type === "error"));

    expect(await messageOf(hub.connect(stranger).accreditAgency(agency.address), errors)).to.equal(
      "Só o dono do Hub pode fazer isso. Conecte a conta dona para credenciar, descredenciar ou alterar a configuração. (NotOwner)",
    );
    expect(await messageOf(hub.revokeAgency(agency.address), errors)).to.contain("não há o que descredenciar");

    await hub.accreditAgency(agency.address);
    const hash = ethers.id("https://exemplo.com/erros");
    await hub.connect(agency).submitClaim(hash, "snapshot");
    const existing = await hub.caseOf(hash);
    const duplicate = await messageOf(hub.connect(agency).submitClaim(hash, "snapshot"), errors);
    expect(duplicate).to.contain(existing).and.contain("(ClaimAlreadyExists)");

    const claim = await ethers.getContractAt("ClaimCase", existing);
    await hub.accreditAgency(reviewer.address);
    const wrongState = await messageOf(claim.connect(reviewer).joinPanel(), errors);
    expect(wrongState).to.contain("estado atual do caso (Aberto)").and.contain("(WrongState)");
  });

  it("recusa na carteira e falha de rede têm mensagens próprias", function () {
    expect(explainError({ code: "ACTION_REJECTED" }, null)).to.equal(
      "Transação recusada na carteira. Nada foi enviado à rede.",
    );
    const network = explainError({ code: "NETWORK_ERROR", message: "x" }, null);
    expect(network).to.match(/^Falha de rede/);
    expect(explainError(new TypeError("Failed to fetch"), null)).to.equal(network);
    expect(explainError({ code: "CALL_EXCEPTION", shortMessage: "missing revert data" }, null)).to.equal(
      "missing revert data",
    );
  });

  it("endereço inválido é barrado antes da transação (sem cair na resolução ENS)", function () {
    // O painel do dono usa isAddress do ethers; "agencia.eth" seria tratado como nome ENS.
    expect(isAddress("agencia.eth")).to.equal(false);
    expect(isAddress("0x123")).to.equal(false);
    expect(isAddress("0x70997970C51812dc3A010C7d01b50e0d17dc79C8")).to.equal(true);
  });
});
