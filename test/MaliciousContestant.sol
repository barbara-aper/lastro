// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

interface IClaimCaseContestant {
    function contest(string calldata justificationCid) external payable;
    function withdraw() external;
}

/// Contestante hostil para os testes de saque do ClaimCase. Ao receber ETH, recusa o envio
/// (reenter = false) ou tenta sacar de novo dentro do proprio saque (reenter = true), guardando
/// o erro que o ClaimCase devolveu a essa tentativa.
contract MaliciousContestant {
    bool public reenter;
    bytes public reentryError;

    function setReenter(bool value) external {
        reenter = value;
    }

    function contestCase(address claimCase) external payable {
        IClaimCaseContestant(claimCase).contest{value: msg.value}("justificativa-cid");
    }

    function withdrawFromCase(address claimCase) external {
        IClaimCaseContestant(claimCase).withdraw();
    }

    receive() external payable {
        if (!reenter) revert();
        try IClaimCaseContestant(msg.sender).withdraw() {} catch (bytes memory err) {
            reentryError = err;
        }
    }
}
