import hardhatToolboxMochaEthersPlugin from "@nomicfoundation/hardhat-toolbox-mocha-ethers";
import { configVariable, defineConfig } from "hardhat/config";

// O FactCheckHub embute o bytecode do ClaimCase (usa "new ClaimCase"), entao o otimizador
// fica ligado em todos os perfis para manter o Hub abaixo do limite de 24 KB (EIP-170).
const solcSettings = {
  version: "0.8.28",
  settings: {
    optimizer: {
      enabled: true,
      runs: 200,
    },
  },
};

export default defineConfig({
  plugins: [hardhatToolboxMochaEthersPlugin],
  solidity: {
    profiles: {
      default: solcSettings,
      production: solcSettings,
    },
  },
  networks: {
    hardhatMainnet: {
      type: "edr-simulated",
      chainType: "l1",
    },
    // Etapa 6 (D28). O RPC padrao e o publico indicado pela professora (nao e segredo); a chave
    // privada da conta que implanta (vira a dona do Hub) fica no keystore:
    //   npx hardhat keystore set PRIVATE_KEY
    // Uma variavel de ambiente com o mesmo nome tem prioridade sobre o keystore e sobre o padrao.
    sepolia: {
      type: "http",
      chainType: "l1",
      url: configVariable("SEPOLIA_RPC_URL", { default: "https://ethereum-sepolia-rpc.publicnode.com" }),
      accounts: [configVariable("PRIVATE_KEY")],
    },
  },
});
