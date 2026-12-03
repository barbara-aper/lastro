import { expect } from "chai";
import { network } from "hardhat";
import { Interface } from "ethers";
import { CONTRACT_ERRORS, CONTRACT_REJECTED, GENERIC_ERROR, explainError } from "../../frontend/src/lib/errors.js";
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

  it("traduz reverts reais com causa e ação esperada, sem nomes de erro na mensagem", async function () {
    const errors = await contractErrors();
    const { hub, others } = await deployHub(ethers);
    const [agency, stranger, reviewer] = others;

    expect(await messageOf(hub.connect(stranger).accreditAgency(agency.address), errors)).to.equal(
      "Só a administração do Lastro pode fazer isso. Conecte a conta administradora para credenciar, descredenciar ou alterar a configuração."
    );

    await hub.accreditAgency(agency.address);
    await hub.accreditAgency(reviewer.address);
    const hash = ethers.id("https://exemplo.com/erros");
    await hub.connect(agency).submitClaim(hash, "snapshot-cid");
    const existing = await hub.caseOf(hash);
    const duplicate = await messageOf(hub.connect(agency).submitClaim(hash, "snapshot-cid"), errors);
    expect(duplicate).to.equal("Já existe um caso para esta URL. Abra o caso existente em vez de submeter de novo.");

    const claim = await ethers.getContractAt("ClaimCase", existing);
    const wrongState = await messageOf(claim.connect(reviewer).joinPanel(), errors);
    expect(wrongState).to.contain('etapa "Aberto"');
    for (const message of [duplicate, wrongState]) expect(message).to.not.match(/\(\w+\)|0x/);
  });

  it("recusa na carteira e falha de rede têm mensagens próprias", function () {
    expect(explainError({ code: "ACTION_REJECTED" }, null)).to.equal(
      "Transação recusada na carteira. Nada foi enviado à rede."
    );
    const rede = explainError({ code: "NETWORK_ERROR" }, null);
    expect(rede).to.match(/^Não foi possível conectar à rede/);
    expect(explainError(new TypeError("Failed to fetch"), null)).to.equal(rede);
  });

  it("erro não reconhecido vira mensagem genérica, sem texto técnico", function () {
    expect(explainError(new Error("could not coalesce error (error={ ... })"), null)).to.equal(GENERIC_ERROR);
    expect(explainError({ code: "CALL_EXCEPTION" }, null)).to.equal(CONTRACT_REJECTED);
    expect(explainError(null, { name: "ErroDesconhecido", args: [] })).to.equal(CONTRACT_REJECTED);
    expect(explainError({ userMessage: "Instale a MetaMask." }, null)).to.equal("Instale a MetaMask.");
  });
});
