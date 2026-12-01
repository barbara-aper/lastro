// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

interface IClaimCaseFinalizer {
    function finalize() external;
    function settleStake() external;
}

contract MockClaimCaseHub {
    mapping(address => bool) private _accredited;

    function setAccredited(address agency, bool accredited) external {
        _accredited[agency] = accredited;
    }

    function isAccredited(address agency) external view returns (bool) {
        return _accredited[agency];
    }

    function finalizeCase(address claimCase) external {
        IClaimCaseFinalizer(claimCase).finalize();
    }

    function settleCaseStake(address claimCase) external {
        IClaimCaseFinalizer(claimCase).settleStake();
    }
}
