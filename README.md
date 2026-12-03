# Lastro

Registro público e auditável de checagens de fatos na blockchain (rede de testes Sepolia).

Agências de checagem credenciadas publicam vereditos sobre conteúdos da internet, identificados pela
URL. Qualquer outra agência pode contestar um veredito depositando uma caução; um painel de agências
revisa o caso e, ao final, a reputação de cada participante é atualizada na própria cadeia. Qualquer
pessoa pode consultar, pela URL, todo o histórico de uma checagem, sem precisar de carteira.

**Acesse a dApp: https://barbara-aper.github.io/lastro/**

Projeto final da disciplina INF17402 (Blockchain), UFES.

## Funcionalidades

- **Consulta pública por URL:** cole o link de uma notícia e veja a linha do tempo completa da
  checagem (submissão, veredito, contestação, votos, resultado), lida diretamente dos eventos da
  cadeia. Variações do mesmo link (`www.`, parâmetros de rastreamento, `#âncora`) levam ao mesmo caso.
- **Ciclo de uma checagem:** submeter alegação → publicar veredito → contestar com caução →
  formar painel de revisão → votar → finalizar. Cada alegação vira um contrato próprio.
- **Feed ao vivo** de novas checagens e vereditos, sem recarregar a página.
- **Ranking de agências** por reputação, atualizado ao vivo.
- **Alertas:** a autora é avisada quando seu veredito é contestado; agências que podem revisar o caso
  recebem um convite para o painel.
- **Contagem regressiva** dos prazos de contestação e de revisão; ações com prazo vencido aparecem
  desabilitadas e explicadas.
- **Saque** da caução devolvida ou da parte recebida como revisor.
- **Exportação do veredito em [ClaimReview](https://schema.org/ClaimReview)** (JSON-LD), o formato que
  buscadores e plataformas usam para exibir checagens.
- **Painel do dono do Hub:** credenciar e descredenciar agências e ajustar prazos, caução e painel.
- **Mensagens de erro em português**, com a causa e o que fazer.

## Rede pública (Sepolia)

| | |
|---|---|
| dApp | https://barbara-aper.github.io/lastro/ |
| Rede | Sepolia (chain ID `11155111`) |
| FactCheckHub | [`0x0bb3E1Debd49E0337c4125605A58fb2F013f3f4c`](https://sepolia.etherscan.io/address/0x0bb3E1Debd49E0337c4125605A58fb2F013f3f4c) |
| Prazos | 5 min para contestar, 10 min para revisar |
| Caução mínima | 0,001 ETH |
| Painel | 1 agência, 1 voto |

Na Sepolia, a consulta por URL funciona sem carteira. Para agir (submeter, publicar, contestar,
revisar), conecte a MetaMask com uma conta credenciada pelo dono do Hub e com ETH de teste
(disponível em faucets da Sepolia).

> É uma rede de testes: nada ali tem valor real. Nunca use a chave de uma carteira com fundos reais.

## Começando

### Pré-requisitos

- [Node.js](https://nodejs.org/) 22.10 ou mais recente e npm
- [MetaMask](https://metamask.io/), apenas para usar a Sepolia

### Instalação

```bash
git clone https://github.com/barbara-aper/lastro.git
cd lastro
npm install
npm --prefix frontend install
```

### Rodar tudo localmente (sem MetaMask)

Em três terminais, na raiz do projeto:

```bash
npm run local:node     # 1. sobe uma blockchain local em http://127.0.0.1:8545
npm run local:deploy   # 2. implanta o Hub e credencia as contas #1 a #5 como agências
npm run front          # 3. abre a dApp em http://localhost:5173
```

Na dApp, escolha uma conta em **"Conta do nó local"**: a `#0` é a dona do Hub, as contas `#1` a `#5`
são agências credenciadas e as demais não têm papel. Trocar de conta permite viver cada papel do
fluxo. Os botões **+1 min**, **+5 min**, **+10 min** e **+1 h** avançam o relógio da blockchain local,
para não esperar os prazos de verdade (não aparecem na Sepolia).

Um roteiro passo a passo com cenários completos está em
[`docs/roteiro-de-validacao.md`](docs/roteiro-de-validacao.md).

### Usar com a Sepolia

Abra a [dApp publicada](https://barbara-aper.github.io/lastro/) (ou rode `npm run front` e abra
http://localhost:5173), clique em **Conectar MetaMask** e selecione a rede Sepolia. A dApp detecta a
rede e usa o Hub implantado lá.

A dApp publicada é atualizada automaticamente a cada push na `main`
([`.github/workflows/pages.yml`](.github/workflows/pages.yml)).

## Testes

```bash
npx hardhat test
```

| Pasta | O que cobre |
|---|---|
| `test/contratos/` | Regras de cada função do `ClaimCase`, administração do `FactCheckHub`, submissão de alegações, os quatro desfechos de um caso com reputação e caução, segurança do saque (reentrância) e limite de tamanho dos contratos |
| `test/dapp/` | Lógica da dApp contra o contrato real: URL canônica, linha do tempo, feed e ranking ao vivo, alertas, prazos, exportação ClaimReview e mensagens de erro |

Para ver a cobertura de linhas dos contratos:

```bash
npx hardhat test --coverage
```

Para a checagem completa (dependências, compilação, tipos, testes e build da dApp):

```bash
./init.sh
```

## Implantar o seu próprio Hub

A conta que implanta vira a dona do Hub. A chave fica no keystore criptografado do Hardhat, nunca em
arquivo do repositório:

```bash
npx hardhat keystore set PRIVATE_KEY
npx hardhat run scripts/deploy.ts --network sepolia
AGENCIES=0xAgencia1,0xAgencia2,0xAgencia3 npx hardhat run scripts/accredit.ts --network sepolia
```

No PowerShell, defina a lista antes de credenciar:

```powershell
$env:AGENCIES = "0xAgencia1,0xAgencia2,0xAgencia3"
npx hardhat run scripts/accredit.ts --network sepolia
```

O deploy grava o endereço do Hub e as ABIs em `frontend/src/contracts/`, de onde a dApp os lê. Por
padrão a rede `sepolia` usa um RPC público; para usar outro, rode
`npx hardhat keystore set SEPOLIA_RPC_URL`.

## Estrutura do repositório

```
contracts/   FactCheckHub.sol (registro e fábrica de casos), ClaimCase.sol (um caso), Types.sol e interfaces/
frontend/    dApp em React + Vite + ethers
shared/      Código usado pela dApp e pelos testes (normalização de URL)
scripts/     Deploy e credenciamento
test/        Testes dos contratos e da dApp
docs/        Documentação do projeto
```

## Tecnologias

Solidity 0.8.28, [Hardhat 3](https://hardhat.org/), [ethers v6](https://docs.ethers.org/v6/),
React 18 e Vite 6.

## Documentação

O desenho dos contratos, as decisões de projeto e o histórico de desenvolvimento estão em
[`docs/`](docs/README.md).

## Autoria e licença

Bárbara Pereira e Raphael Correia Dornelas. Distribuído sob a licença [MIT](LICENSE).
