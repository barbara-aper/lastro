# Plano de trabalho

> O que falta até a entrega, em etapas. O detalhe verificável de cada item está em
> [`../feature_list.json`](../feature_list.json) (campo `etapa`); o histórico das sessões em
> [`progresso.md`](progresso.md).

**Prazos:** Entrega 2 (contrato na Sepolia + dApp via http + código no GitHub + vídeo dos testes) até
**03/dez/2026, 17h**. Entrega 3 (apresentação de 4–5 min com perguntas técnicas sobre o código)
entre 03 e 10/dez.

## Como cada etapa anda

1. A etapa é revisada (escopo, decisões pendentes, testes previstos) e só começa com o ok do responsável.
2. Implementação seguindo os cabeçalhos dos contratos e as decisões de [`decisoes.md`](decisoes.md).
3. `./init.sh` passando (build, typecheck e todos os testes).
4. `feature_list.json` atualizado (`"passes": true` só com teste passando) e sessão registrada em `progresso.md`.
5. Commit feito por um humano, com a lista de arquivos e a mensagem sugeridas ao fim da etapa.
6. Explicação da etapa para a defesa técnica (decisões, trechos importantes, perguntas prováveis).

## Etapas

| Etapa | Conteúdo | Depende de | Precisa de humano | Situação |
|---|---|---|---|---|
| 0 | Ambiente: otimizador, solc único, limpeza do `package.json`, teste de bytecode | — | — | ✅ pronta |
| 1 | Hub: modifiers, construtor, `setConfig`, `transferOwnership`, `accreditAgency`, `revokeAgency`, `isAccredited`, `getAgency` | 0 | — | ✅ pronta |
| B | ClaimCase completo com testes (Pessoa B) | — | — | ✅ pronta |
| C | Ajustes no ClaimCase: D10 (revogação), D11 (`_canFinalize`), testes traduzidos (D15) | B | — | ✅ pronta |
| 2+3 | Hub: `agenciesCount`, `listAgencies`, `casesCount`, `listCases` (paginação); `submitClaim` (factory); `shared/canonical-url.js` (D13, D21, D25) | 1 | — | ✅ pronta |
| 4+5 | Hub: `_changeReputation`, `_applyReputation` (D14), `finalizeCase`; integração com o ClaimCase real: todos os desfechos, saque, agência revogada no meio do caso, reputação preservada no recredenciamento (D20) | 2+3 | — | ✅ pronta |
| V | **Validação e domínio do código** (D26): deploy local com credenciamento das agências de teste; bancada em `frontend/` (React + Vite) que já é a base da dApp: carteira, painel do dono, lista de casos e todas as ações do caso, avanço de tempo só no nó local; roteiro de validação com cenários manuais e leitura cruzada dos contratos | 4+5 | executar o roteiro (os dois) | ✅ concluída pela dupla |
| 🏁 | **Marco: ClaimCase congelado** (não muda mais até o deploy), decidido com base no roteiro executado | V | confirmação da dupla | ✅ acordado pela dupla |
| 6 | Deploy na Sepolia com os scripts da Etapa V (D18) e a configuração da demo (D17), pelo RPC público da professora (D28); endereço no front e no README | V e marco | `PRIVATE_KEY` no keystore; 3 endereços com ETH de Sepolia; ok para o deploy | ✅ concluída |
| 7 | dApp completa sobre a bancada da Etapa V (D22): consulta por URL com linha do tempo, feed e ranking ao vivo, alertas de contestação e de convocação, contagem regressiva, export ClaimReview, acabamento visual | V; endereço final da Etapa 6 | testar com MetaMask | ✅ features prontas; falta o teste com MetaMask na Sepolia |
| 8 | Fechamento: README (arquitetura, decisões, limitações, endereços, como rodar), hospedagem (D23), checklist da entrega, PR `raphael → main` | 7 | ativar hospedagem; abrir a PR | ✅ concluída |
| 🏁 | **Marcos de entrega:** vídeo dos testes, envio do Forms até 03/dez 17h, agendamento e apresentação (D24) | 8 | dupla | ⏳ |

## Etapa V em detalhe (D26)

**Por quê:** congelar o ClaimCase é irreversível na prática (ele vai embutido no Hub). Antes disso,
a dupla precisa dominar o código dos dois contratos e ver o fluxo inteiro funcionando por uma
interface, o que também testa se a superfície dos contratos (leituras e eventos) basta para a dApp.

**Entregas**
1. `scripts/deploy.ts` no molde boilerplate (grava ABI e endereço em `frontend/src/contracts/`) e
   `scripts/accredit.ts` (credencia uma lista de endereços). Rodam em `npx hardhat node`. (F20, F21)
2. Bancada em `frontend/` (React + Vite, ethers v6): conexão de carteira e checagem de rede,
   painel do dono, lista de casos com `getSummary`, página do caso com as ações permitidas no
   estado atual, saldo para saque e botão "avançar tempo" (só no nó local). Não é descartável:
   a Etapa 7 constrói em cima dela. (F23, F29, F30, F37)
3. `docs/roteiro-de-validacao.md`: cenários manuais com resultado esperado (quatro desfechos,
   duplicidade, revogação no meio do caso, saque) e roteiro de leitura cruzada, em que cada pessoa
   explica o contrato da outra, com as perguntas prováveis da defesa. (F38)
4. Execução do roteiro pelos dois e registro do que foi encontrado em `progresso.md`. (F39)

**Saída:** roteiro executado sem pendências (ou com as correções feitas e testadas) → marco
"ClaimCase congelado" (F19).

## Etapa 6 em detalhe (Sepolia)

**Conexão (D28):** o `hardhat.config.ts` já tem a rede `sepolia`.
- **RPC:** usa por padrão o RPC público indicado pela professora,
  `https://ethereum-sepolia-rpc.publicnode.com`, que não precisa de conta nem de chave de API. Esse
  endereço faz o papel da URL da Infura do tutorial do Hardhat 2.
- **Chave:** a chave privada vem de `PRIVATE_KEY`, no mesmo padrão do Voting-dApp. Fica no
  **keystore do Hardhat**, que é criptografado e é o equivalente, no Hardhat 3, ao `vars` ou ao
  `.env` do tutorial. A conta dessa chave é quem implanta e, portanto, a dona do Hub.

**Passo a passo**
1. **(humano)** Escolher a conta que vai ser a dona e pôr ETH de Sepolia nela pela faucet. O deploy
   do Hub e o credenciamento custam pouco, mas precisam de saldo.
2. **(humano)** Guardar a chave no keystore. Na primeira vez, o Hardhat pede para criar uma senha.
   ```bash
   npx hardhat keystore set PRIVATE_KEY
   ```
   - Para trocar de RPC (Infura, Alchemy), basta `npx hardhat keystore set SEPOLIA_RPC_URL`.
   - Uma variável de ambiente com o mesmo nome também funciona e tem prioridade sobre o keystore.
     Mas nunca ponha a chave em arquivo versionado.
3. **(humano)** Passar os 3 endereços das agências. Pela D17, bastam 3 carteiras com ETH de
   Sepolia: autor, contestante e revisor.
4. **Implantar:**
   ```bash
   npx hardhat run scripts/deploy.ts --network sepolia
   ```
   Isso grava `"11155111": <endereço>` em `frontend/src/contracts/addresses.json`.
5. **Credenciar:**
   ```bash
   AGENCIES=0x...,0x...,0x... npx hardhat run scripts/accredit.ts --network sepolia
   ```
6. **Conferir** `config()` e `isAccredited` (F22), abrir a bancada com a MetaMask na Sepolia
   (F23) e confirmar que o avanço de tempo não aparece (F37).
7. **Registrar** o endereço no README e o link no Etherscan.

## Ritmo sugerido

| Data | Etapas |
|---|---|
| 01/dez | C, 2+3, 4+5 (só contratos e testes) ✅; V começa (scripts e bancada) |
| 02/dez (manhã) | dupla executa o roteiro da Etapa V → correções → marco congelado → 6 |
| 02/dez (tarde) | 7 |
| 03/dez (manhã) | 8, folga para correções e marcos de entrega |

## O que fica com os humanos

Commits, push e PR; obter ETH de Sepolia nas faucets; guardar RPC e chave no keystore do Hardhat
(`npx hardhat keystore set PRIVATE_KEY`; o RPC público já é o padrão, D28);
assinar transações na MetaMask; ativar a hospedagem no GitHub; vídeo, Forms e apresentação.
