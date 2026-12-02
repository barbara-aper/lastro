# Lastro

Registro público e auditável de checagens de fatos na Sepolia, projeto final de INF17402 (UFES).

## Implantação ativa na Sepolia

- Rede: Sepolia, chain ID `11155111`.
- FactCheckHub: `0x0bb3E1Debd49E0337c4125605A58fb2F013f3f4c`
- [Ver contrato no Sepolia Etherscan](https://sepolia.etherscan.io/address/0x0bb3E1Debd49E0337c4125605A58fb2F013f3f4c)
- Configuração da demo: contestação de 5 minutos, revisão de 10 minutos, caução mínima de `0.001 ETH`, painel de 1 agência e quórum de 1 voto.

Este é um deploy de testnet. Endereços e transações são públicos; não use chaves privadas de carteiras com fundos reais.

To learn more about Hardhat 3, please visit the [Getting Started guide](https://hardhat.org/docs/getting-started#getting-started-with-hardhat-3). To share your feedback, join our [Hardhat 3](https://hardhat.org/hardhat3-telegram-group) Telegram group or [open an issue](https://github.com/NomicFoundation/hardhat/issues/new) in our GitHub issue tracker.

## Project Overview

This example project includes:

- A simple Hardhat configuration file.
- Foundry-compatible Solidity unit tests.
- TypeScript integration tests using `mocha` and ethers.js
- Examples demonstrating how to connect to different types of networks, including locally simulating OP mainnet.

## Usage

### Running Tests

To run all the tests in the project, execute the following command:

```shell
npx hardhat test
```

You can also selectively run the Solidity or `mocha` tests:

```shell
npx hardhat test solidity
npx hardhat test mocha
```

### Deploy e credenciamento

O deploy usa a chave `PRIVATE_KEY` guardada no keystore do Hardhat. O endereço da carteira que implanta é o dono do Hub.

```shell
npx hardhat keystore set PRIVATE_KEY
npx hardhat run scripts/deploy.ts --network sepolia
```

Para credenciar agências no PowerShell, informe somente os endereços públicos:

```powershell
$env:AGENCIES = "0xEnderecoAutor,0xEnderecoContestante,0xEnderecoRevisor"
npx hardhat run scripts/accredit.ts --network sepolia
Remove-Item Env:AGENCIES
```

Não compartilhe nem salve no repositório a chave privada ou a senha do keystore. A dApp local é iniciada com `npm run front`; conecte o MetaMask à Sepolia para interagir com o Hub.
