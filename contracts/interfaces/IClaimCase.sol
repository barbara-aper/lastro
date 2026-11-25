// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "../Types.sol";

/*
 * Parte do ClaimCase que o Hub enxerga.
 * ARQUIVO CONGELADO: ja esta completo. Nao altere sem combinar com a dupla.
 *
 * Os getters simples (contentHash, author, contestant, state, originalVerdict, finalVerdict, outcome)
 * sao implementados no ClaimCase como variaveis de estado "public override".
 */
interface IClaimCase {
    // ----- leituras simples -----
    function contentHash() external view returns (bytes32);
    function author() external view returns (address);
    function contestant() external view returns (address);
    function state() external view returns (CaseState);
    function originalVerdict() external view returns (Verdict);
    function finalVerdict() external view returns (Verdict);
    function outcome() external view returns (Outcome);

    // ----- leituras com logica -----
    function canFinalize() external view returns (bool);
    function getPanel() external view returns (address[] memory);
    function voteOf(address reviewer) external view returns (Verdict);
    function getSummary() external view returns (CaseSummary memory);

    // ----- escritas (somente o Hub pode chamar) -----
    function finalize() external;
    function settleStake() external;
}
