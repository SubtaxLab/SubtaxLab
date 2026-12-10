// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {SubtexEscrow} from "../src/SubtexEscrow.sol";

contract DeployScript is Script {
    address payable public constant TREASURY = payable(0xf7674b8997D45E483400A0c725d6FF75CCaA45Ca);

    function run() external returns (SubtexEscrow escrow) {
        address arbiter = vm.envAddress("ARBITER");
        uint16 feeBps = uint16(vm.envUint("FEE_BPS"));
        uint256 maxBounty = vm.envUint("MAX_BOUNTY_WEI");
        uint256 studioMaxBounty = vm.envUint("STUDIO_MAX_BOUNTY_WEI");
        uint256 studioPrice = vm.envUint("STUDIO_PRICE_WEI");

        vm.startBroadcast();
        escrow = new SubtexEscrow(
            TREASURY,
            arbiter,
            feeBps,
            maxBounty,
            studioMaxBounty,
            studioPrice
        );
        vm.stopBroadcast();

        console2.log("SubtexEscrow deployed at:", address(escrow));
        console2.log("Treasury (immutable):", TREASURY);
        console2.log("Arbiter:", arbiter);
    }
}
