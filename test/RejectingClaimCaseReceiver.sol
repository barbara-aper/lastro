// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

interface IClaimCaseContestant {
    function contest(string calldata justificationCid) external payable;
    function withdraw() external;
}

contract RejectingClaimCaseReceiver {
    receive() external payable {
        revert();
    }

    function contestCase(address claimCase) external payable {
        IClaimCaseContestant(claimCase).contest{value: msg.value}("reason-cid");
    }

    function withdrawFromCase(address claimCase) external {
        IClaimCaseContestant(claimCase).withdraw();
    }
}
