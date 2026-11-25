// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/*
 * Parte do Hub que o ClaimCase enxerga.
 * ARQUIVO CONGELADO: ja esta completo. Nao altere sem combinar com a dupla.
 */
interface IFactCheckHub {
    /// @notice Diz se um endereco e uma agencia atualmente credenciada.
    /// @dev Implementada pelo FactCheckHub (Pessoa A) e chamada pelo ClaimCase (Pessoa B)
    ///      nos modifiers que exigem agencia credenciada.
    function isAccredited(address agency) external view returns (bool);
}
