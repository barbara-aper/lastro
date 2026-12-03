# Lastro — Hardhat 3 + ethers

Registro público de checagens de fatos na Sepolia (projeto final de INF17402, UFES).
Idioma do projeto: **português** (documentação, testes, mensagens de commit).

## Antes de começar qualquer sessão

1. Leia [`docs/guia-do-projeto.md`](docs/guia-do-projeto.md) (contexto e regras), [`docs/plano.md`](docs/plano.md) (etapas) e as últimas entradas de [`docs/progresso.md`](docs/progresso.md).
2. Veja em [`feature_list.json`](feature_list.json) quais features ainda têm `"passes": false` na etapa atual.
3. Rode `./init.sh` para confirmar que o ponto de partida está verde.

## Ao terminar uma etapa

- `./init.sh` precisa passar.
- Marque `"passes": true` só nas features cuja verificação foi cumprida; nunca apague features nem afrouxe a verificação.
- Registre a sessão em `docs/progresso.md` e qualquer decisão nova em `docs/decisoes.md` (com o próximo ID livre).
- Commits são feitos pelos humanos: entregue a lista de arquivos e uma mensagem sugerida.

## Regras do código

- `contracts/Types.sol` e `contracts/interfaces/` são o contrato entre as duas pessoas: não mudam sem acordo da dupla.
- O cabeçalho `@dev` de cada função é a documentação: mudou a regra, mude o cabeçalho.
- Erros customizados em vez de strings de revert; nada de texto livre on-chain (só hashes e CIDs).
- Código legível e sem complexidade desnecessária.

## Estrutura

```
contracts/        FactCheckHub.sol (Pessoa A), ClaimCase.sol (Pessoa B), Types.sol e interfaces/ (congelados)
test/             Testes (Mocha + Chai + ethers): contratos/ (Hub e ClaimCase), dapp/ (frontend/src/lib e shared/),
                  helpers/ e contratos auxiliares de teste (*.sol)
shared/           Código JS puro compartilhado entre testes e dApp (ex.: canonical-url.js)
scripts/          Scripts rodados com `npx hardhat run` (deploy, credenciamento)
frontend/         dApp
docs/             Guia, decisões, plano, progresso e referências
feature_list.json Lista verificável de features
init.sh           Checagem completa (dependências, build, typecheck, testes)
```

Rodar localmente: `npm run local:node`, `npm run local:deploy` e `npm run front` (detalhes em `docs/roteiro-de-validacao.md`).

## Trabalhando com o Hardhat

Ao escrever ou alterar testes, configurar o `hardhat.config.ts` ou interagir com a rede via TypeScript, use a skill **`hardhat`**. Ela cobre testes em Solidity e TypeScript, a API `network.create()`, `networkHelpers` e o fluxo compilar-e-checar-tipos, e aponta para a skill `hardhat-toolbox-mocha-ethers` (signers, interação com contratos, asserções).

## Referências externas

- Hardhat 3 — https://hardhat.org/llms.txt
- ethers.js — https://docs.ethers.org/v6/
