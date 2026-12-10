// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {SubtexEscrow} from "../src/SubtexEscrow.sol";

/// @dev Helper contract that can toggle rejecting ETH and optionally attempt reentrancy.
contract ToggleReceiver {
    bool public acceptEth;
    bool public attemptReenterWithdraw;
    bool public attemptReenterSubmit;
    SubtexEscrow public target;
    bytes32 public targetId;

    constructor(bool _acceptEth) {
        acceptEth = _acceptEth;
    }

    function setAccept(bool _acceptEth) external {
        acceptEth = _acceptEth;
    }

    function configureAttack(SubtexEscrow _target, bytes32 _id, bool _reWithdraw, bool _reSubmit) external {
        target = _target;
        targetId = _id;
        attemptReenterWithdraw = _reWithdraw;
        attemptReenterSubmit = _reSubmit;
    }

    function callWithdraw(SubtexEscrow escrow) external {
        escrow.withdraw();
    }

    receive() external payable {
        if (!acceptEth) revert("rejecting ETH");
        if (attemptReenterWithdraw) {
            target.withdraw();
        }
        if (attemptReenterSubmit) {
            target.submitVerdict(targetId, true, bytes32(uint256(999)));
        }
    }
}

contract SubtexEscrowTest is Test {
    address payable internal constant TREASURY = payable(0xf7674b8997D45E483400A0c725d6FF75CCaA45Ca);

    uint16 internal constant FEE_BPS = 250; // 2.5%
    uint256 internal constant MAX_BOUNTY = 1 ether;
    uint256 internal constant STUDIO_MAX_BOUNTY = 10 ether;
    uint256 internal constant STUDIO_PRICE = 0.05 ether;

    SubtexEscrow internal escrow;
    address internal owner;
    address internal arbiter;
    address internal requester;
    address internal runner;
    address internal other;

    bytes32 internal constant CAP_1 = keccak256("capsule-1");
    bytes32 internal constant CAP_2 = keccak256("capsule-2");
    bytes32 internal constant RULE_HASH = keccak256("rule-json");
    bytes32 internal constant CIPHER_HASH = keccak256("cipher-sha256");
    bytes32 internal constant REPORT_HASH = keccak256("report-sha256");

    function setUp() public {
        owner = address(this);
        arbiter = makeAddr("arbiter");
        requester = makeAddr("requester");
        runner = makeAddr("runner");
        other = makeAddr("other");

        vm.deal(requester, 100 ether);
        vm.deal(other, 100 ether);

        escrow = new SubtexEscrow(
            TREASURY,
            arbiter,
            FEE_BPS,
            MAX_BOUNTY,
            STUDIO_MAX_BOUNTY,
            STUDIO_PRICE
        );
    }

    function _defaultDeadline() internal view returns (uint64) {
        return uint64(block.timestamp + 2 days);
    }

    // 1. Constructor tests
    function test_ConstructorStoresStateAndRevertsInvalid() public {
        assertEq(escrow.treasury(), TREASURY);
        assertEq(escrow.arbiter(), arbiter);
        assertEq(escrow.feeBps(), FEE_BPS);
        assertEq(escrow.maxBounty(), MAX_BOUNTY);
        assertEq(escrow.studioMaxBounty(), STUDIO_MAX_BOUNTY);
        assertEq(escrow.studioPrice(), STUDIO_PRICE);
        assertEq(escrow.owner(), owner);

        vm.expectRevert(SubtexEscrow.ZeroAddress.selector);
        new SubtexEscrow(payable(address(0)), arbiter, FEE_BPS, MAX_BOUNTY, STUDIO_MAX_BOUNTY, STUDIO_PRICE);

        vm.expectRevert(SubtexEscrow.ZeroAddress.selector);
        new SubtexEscrow(TREASURY, address(0), FEE_BPS, MAX_BOUNTY, STUDIO_MAX_BOUNTY, STUDIO_PRICE);

        vm.expectRevert(SubtexEscrow.FeeTooHigh.selector);
        new SubtexEscrow(TREASURY, arbiter, 501, MAX_BOUNTY, STUDIO_MAX_BOUNTY, STUDIO_PRICE);
    }

    // 2. quote()
    function test_QuoteCalculation() public view {
        (uint256 fee, uint256 total) = escrow.quote(1 ether);
        assertEq(fee, 0.025 ether);
        assertEq(total, 1.025 ether);
    }

    // 3. createCapsule
    function test_CreateCapsuleSealedAndMatchedHappyPath() public {
        uint64 dl = _defaultDeadline();
        uint256 bounty = 0.4 ether;
        (uint256 fee, uint256 total) = escrow.quote(bounty);

        {
            vm.expectEmit(true, true, true, true);
            emit SubtexEscrow.CapsuleSealed(CAP_1, requester, address(0), bounty, fee, dl, RULE_HASH, CIPHER_HASH);
            vm.prank(requester);
            escrow.createCapsule{value: total}(CAP_1, bounty, dl, RULE_HASH, CIPHER_HASH, address(0));

            (
                address cReq,
                address cRun,
                uint128 cBounty,
                uint128 cFee,
                uint64 cDl,
                SubtexEscrow.Status cStatus,
                bytes32 cRule,
                bytes32 cCipher
            ) = escrow.capsules(CAP_1);

            assertEq(cReq, requester);
            assertEq(cRun, address(0));
            assertEq(cBounty, bounty);
            assertEq(cFee, fee);
            assertEq(cDl, dl);
            assertEq(uint8(cStatus), uint8(SubtexEscrow.Status.Sealed));
            assertEq(cRule, RULE_HASH);
            assertEq(cCipher, CIPHER_HASH);
        }

        // Matched with upfront runner
        {
            vm.expectEmit(true, true, true, true);
            emit SubtexEscrow.CapsuleSealed(CAP_2, requester, runner, bounty, fee, dl, RULE_HASH, CIPHER_HASH);
            vm.expectEmit(true, true, false, false);
            emit SubtexEscrow.RunnerAssigned(CAP_2, runner);
            vm.prank(requester);
            escrow.createCapsule{value: total}(CAP_2, bounty, dl, RULE_HASH, CIPHER_HASH, runner);

            (, address cRun2, , , , SubtexEscrow.Status cStatus2, , ) = escrow.capsules(CAP_2);
            assertEq(cRun2, runner);
            assertEq(uint8(cStatus2), uint8(SubtexEscrow.Status.Matched));
        }
    }

    function test_CreateCapsuleRevertsInvalidInputs() public {
        uint64 dl = _defaultDeadline();
        (, uint256 total) = escrow.quote(0.5 ether);

        vm.prank(requester);
        escrow.createCapsule{value: total}(CAP_1, 0.5 ether, dl, RULE_HASH, CIPHER_HASH, address(0));

        // Duplicate id
        vm.expectRevert(SubtexEscrow.AlreadyExists.selector);
        vm.prank(requester);
        escrow.createCapsule{value: total}(CAP_1, 0.5 ether, dl, RULE_HASH, CIPHER_HASH, address(0));

        // Zero bounty
        vm.expectRevert(SubtexEscrow.BadBounty.selector);
        vm.prank(requester);
        escrow.createCapsule{value: 0}(CAP_2, 0, dl, RULE_HASH, CIPHER_HASH, address(0));

        // Bounty > cap
        uint256 overCap = MAX_BOUNTY + 1;
        (, uint256 overTotal) = escrow.quote(overCap);
        vm.expectRevert(SubtexEscrow.BadBounty.selector);
        vm.prank(requester);
        escrow.createCapsule{value: overTotal}(CAP_2, overCap, dl, RULE_HASH, CIPHER_HASH, address(0));

        // Wrong msg.value
        vm.expectRevert(SubtexEscrow.WrongValue.selector);
        vm.prank(requester);
        escrow.createCapsule{value: total - 1}(CAP_2, 0.5 ether, dl, RULE_HASH, CIPHER_HASH, address(0));

        // Deadline too soon (<= timestamp + 1 hours)
        vm.expectRevert(SubtexEscrow.BadDeadline.selector);
        vm.prank(requester);
        escrow.createCapsule{value: total}(CAP_2, 0.5 ether, uint64(block.timestamp + 1 hours), RULE_HASH, CIPHER_HASH, address(0));

        // Deadline too far (> timestamp + 30 days)
        vm.expectRevert(SubtexEscrow.BadDeadline.selector);
        vm.prank(requester);
        escrow.createCapsule{value: total}(CAP_2, 0.5 ether, uint64(block.timestamp + 30 days + 1), RULE_HASH, CIPHER_HASH, address(0));

        // Runner == requester
        vm.expectRevert(SubtexEscrow.NotAllowed.selector);
        vm.prank(requester);
        escrow.createCapsule{value: total}(CAP_2, 0.5 ether, dl, RULE_HASH, CIPHER_HASH, requester);

        // Paused
        escrow.pause();
        vm.expectRevert();
        vm.prank(requester);
        escrow.createCapsule{value: total}(CAP_2, 0.5 ether, dl, RULE_HASH, CIPHER_HASH, address(0));
    }

    // 4. Studio purchases
    function test_PurchaseStudioSendsToTreasuryAndExtendsCap() public {
        uint256 treasuryBefore = TREASURY.balance;

        // Wrong value reverts
        vm.expectRevert(SubtexEscrow.WrongValue.selector);
        vm.prank(requester);
        escrow.purchaseStudio{value: STUDIO_PRICE - 1}();

        // First purchase
        uint64 expected1 = uint64(block.timestamp + escrow.STUDIO_PERIOD());
        vm.expectEmit(true, false, false, true);
        emit SubtexEscrow.StudioPurchased(requester, expected1, STUDIO_PRICE);
        vm.prank(requester);
        escrow.purchaseStudio{value: STUDIO_PRICE}();

        assertEq(TREASURY.balance - treasuryBefore, STUDIO_PRICE);
        assertEq(escrow.studioUntil(requester), expected1);
        assertEq(escrow.bountyCap(requester), STUDIO_MAX_BOUNTY);

        // Second purchase 10 days later stacks 30 days on top of existing studioUntil
        vm.warp(block.timestamp + 10 days);
        vm.prank(requester);
        escrow.purchaseStudio{value: STUDIO_PRICE}();
        assertEq(TREASURY.balance - treasuryBefore, STUDIO_PRICE * 2);
        assertEq(escrow.studioUntil(requester), expected1 + uint64(escrow.STUDIO_PERIOD()));

        // Can now seal a capsule above standard MAX_BOUNTY
        uint256 bigBounty = 5 ether;
        (, uint256 bigTotal) = escrow.quote(bigBounty);
        vm.prank(requester);
        escrow.createCapsule{value: bigTotal}(CAP_1, bigBounty, _defaultDeadline(), RULE_HASH, CIPHER_HASH, address(0));
    }

    // 5. assignRunner
    function test_AssignRunnerPermissionsAndEdgeCases() public {
        uint64 dl = _defaultDeadline();
        (, uint256 total) = escrow.quote(0.5 ether);

        vm.expectRevert(SubtexEscrow.NotFound.selector);
        vm.prank(requester);
        escrow.assignRunner(CAP_1, runner);

        vm.prank(requester);
        escrow.createCapsule{value: total}(CAP_1, 0.5 ether, dl, RULE_HASH, CIPHER_HASH, address(0));

        // Stranger cannot assign
        vm.expectRevert(SubtexEscrow.NotAllowed.selector);
        vm.prank(other);
        escrow.assignRunner(CAP_1, runner);

        // Zero address or requester cannot be runner
        vm.expectRevert(SubtexEscrow.ZeroAddress.selector);
        vm.prank(requester);
        escrow.assignRunner(CAP_1, address(0));

        vm.expectRevert(SubtexEscrow.NotAllowed.selector);
        vm.prank(arbiter);
        escrow.assignRunner(CAP_1, requester);

        // After deadline reverts
        uint256 snap = vm.snapshotState();
        vm.warp(dl);
        vm.expectRevert(SubtexEscrow.TooLate.selector);
        vm.prank(requester);
        escrow.assignRunner(CAP_1, runner);
        vm.revertToState(snap);

        // Arbiter can assign
        vm.expectEmit(true, true, false, false);
        emit SubtexEscrow.RunnerAssigned(CAP_1, runner);
        vm.prank(arbiter);
        escrow.assignRunner(CAP_1, runner);

        // Assigning again fails with BadState
        vm.expectRevert(SubtexEscrow.BadState.selector);
        vm.prank(requester);
        escrow.assignRunner(CAP_1, other);

        // Requester can also assign on a fresh Sealed capsule
        vm.prank(requester);
        escrow.createCapsule{value: total}(CAP_2, 0.5 ether, dl, RULE_HASH, CIPHER_HASH, address(0));
        vm.prank(requester);
        escrow.assignRunner(CAP_2, runner);
    }

    // 6. applyToRun & registerRunner
    function test_ApplyToRunAndRegisterRunner() public {
        uint64 dl = _defaultDeadline();
        (, uint256 total) = escrow.quote(0.2 ether);

        vm.expectEmit(true, false, false, true);
        emit SubtexEscrow.RunnerRegistered(runner, "cipher-9");
        vm.prank(runner);
        escrow.registerRunner("cipher-9");

        vm.expectRevert(SubtexEscrow.NotAllowed.selector);
        vm.prank(runner);
        escrow.registerRunner("ab");

        vm.prank(requester);
        escrow.createCapsule{value: total}(CAP_1, 0.2 ether, dl, RULE_HASH, CIPHER_HASH, address(0));

        vm.expectRevert(SubtexEscrow.NotAllowed.selector);
        vm.prank(requester);
        escrow.applyToRun(CAP_1);

        vm.expectEmit(true, true, false, false);
        emit SubtexEscrow.RunnerApplied(CAP_1, runner);
        vm.prank(runner);
        escrow.applyToRun(CAP_1);
    }

    // 7. submitVerdict PASS and FAIL
    function test_SubmitVerdictPassPaysRunnerAndTreasury() public {
        uint256 bounty = 0.8 ether;
        (uint256 fee, uint256 total) = escrow.quote(bounty);

        vm.prank(requester);
        escrow.createCapsule{value: total}(CAP_1, bounty, _defaultDeadline(), RULE_HASH, CIPHER_HASH, runner);

        // Only arbiter
        vm.expectRevert(SubtexEscrow.NotAllowed.selector);
        vm.prank(requester);
        escrow.submitVerdict(CAP_1, true, REPORT_HASH);

        uint256 runnerBefore = runner.balance;
        uint256 treasuryBefore = TREASURY.balance;

        vm.expectEmit(true, false, false, true);
        emit SubtexEscrow.VerdictSubmitted(CAP_1, true, REPORT_HASH);
        vm.prank(arbiter);
        escrow.submitVerdict(CAP_1, true, REPORT_HASH);

        assertEq(runner.balance - runnerBefore, bounty);
        assertEq(TREASURY.balance - treasuryBefore, fee);
        assertEq(address(escrow).balance, 0);

        (, , , , , SubtexEscrow.Status st, , ) = escrow.capsules(CAP_1);
        assertEq(uint8(st), uint8(SubtexEscrow.Status.Passed));

        // Cannot submit twice
        vm.expectRevert(SubtexEscrow.BadState.selector);
        vm.prank(arbiter);
        escrow.submitVerdict(CAP_1, true, REPORT_HASH);
    }

    function test_SubmitVerdictFailRefundsRequesterZeroTreasuryFee() public {
        uint256 bounty = 0.8 ether;
        uint64 dl = _defaultDeadline();
        (, uint256 total) = escrow.quote(bounty);

        vm.prank(requester);
        escrow.createCapsule{value: total}(CAP_1, bounty, dl, RULE_HASH, CIPHER_HASH, runner);

        uint256 reqBefore = requester.balance;
        uint256 treasuryBefore = TREASURY.balance;

        vm.expectEmit(true, false, false, true);
        emit SubtexEscrow.VerdictSubmitted(CAP_1, false, REPORT_HASH);
        vm.expectEmit(true, true, false, true);
        emit SubtexEscrow.Refunded(CAP_1, requester, total);
        vm.prank(arbiter);
        escrow.submitVerdict(CAP_1, false, REPORT_HASH);

        assertEq(requester.balance - reqBefore, total);
        assertEq(TREASURY.balance - treasuryBefore, 0);
        assertEq(address(escrow).balance, 0);

        (, , , , , SubtexEscrow.Status st, , ) = escrow.capsules(CAP_1);
        assertEq(uint8(st), uint8(SubtexEscrow.Status.Failed));
    }

    function test_SubmitVerdictRevertsAfterGrace() public {
        uint64 dl = _defaultDeadline();
        (, uint256 total) = escrow.quote(0.2 ether);

        vm.prank(requester);
        escrow.createCapsule{value: total}(CAP_1, 0.2 ether, dl, RULE_HASH, CIPHER_HASH, runner);

        vm.warp(uint256(dl) + escrow.GRACE() + 1);
        vm.expectRevert(SubtexEscrow.TooLate.selector);
        vm.prank(arbiter);
        escrow.submitVerdict(CAP_1, true, REPORT_HASH);
    }

    // 8. cancel (works even while paused)
    function test_CancelOnlyRequesterOnlySealedEvenWhenPaused() public {
        (, uint256 total) = escrow.quote(0.5 ether);

        vm.prank(requester);
        escrow.createCapsule{value: total}(CAP_1, 0.5 ether, _defaultDeadline(), RULE_HASH, CIPHER_HASH, address(0));

        vm.expectRevert(SubtexEscrow.NotAllowed.selector);
        vm.prank(other);
        escrow.cancel(CAP_1);

        escrow.pause();
        uint256 reqBefore = requester.balance;
        vm.prank(requester);
        escrow.cancel(CAP_1);
        assertEq(requester.balance - reqBefore, total);
        assertEq(address(escrow).balance, 0);
        escrow.unpause();

        // Matched capsule cannot be cancelled
        vm.prank(requester);
        escrow.createCapsule{value: total}(CAP_2, 0.5 ether, _defaultDeadline(), RULE_HASH, CIPHER_HASH, runner);
        vm.expectRevert(SubtexEscrow.BadState.selector);
        vm.prank(requester);
        escrow.cancel(CAP_2);
    }

    // 9. refundExpired
    function test_RefundExpiredTimingAndPermissions() public {
        uint64 dl = _defaultDeadline();
        (, uint256 total) = escrow.quote(0.3 ether);

        vm.prank(requester);
        escrow.createCapsule{value: total}(CAP_1, 0.3 ether, dl, RULE_HASH, CIPHER_HASH, runner);

        // Strictly > deadline + GRACE required
        vm.warp(uint256(dl) + escrow.GRACE());
        vm.expectRevert(SubtexEscrow.TooEarly.selector);
        vm.prank(requester);
        escrow.refundExpired(CAP_1);

        vm.warp(uint256(dl) + escrow.GRACE() + 1);
        vm.expectRevert(SubtexEscrow.NotAllowed.selector);
        vm.prank(other);
        escrow.refundExpired(CAP_1);

        // Works even when paused
        escrow.pause();
        uint256 reqBefore = requester.balance;
        vm.prank(requester);
        escrow.refundExpired(CAP_1);
        assertEq(requester.balance - reqBefore, total);
        assertEq(address(escrow).balance, 0);
    }

    // 10. Push failure -> pendingWithdrawals -> withdraw()
    function test_PushFailureFallsBackToWithdraw() public {
        ToggleReceiver badRunner = new ToggleReceiver(false);
        uint256 bounty = 0.5 ether;
        (uint256 fee, uint256 total) = escrow.quote(bounty);

        vm.prank(requester);
        escrow.createCapsule{value: total}(CAP_1, bounty, _defaultDeadline(), RULE_HASH, CIPHER_HASH, address(badRunner));

        uint256 treasuryBefore = TREASURY.balance;
        vm.prank(arbiter);
        escrow.submitVerdict(CAP_1, true, REPORT_HASH);

        assertEq(TREASURY.balance - treasuryBefore, fee);
        assertEq(escrow.pendingWithdrawals(address(badRunner)), bounty);
        assertEq(address(escrow).balance, bounty);

        // Withdraw fails while still rejecting
        vm.expectRevert(SubtexEscrow.TransferFailed.selector);
        badRunner.callWithdraw(escrow);

        // Toggle accepting ETH and withdraw
        badRunner.setAccept(true);
        badRunner.callWithdraw(escrow);
        assertEq(escrow.pendingWithdrawals(address(badRunner)), 0);
        assertEq(address(badRunner).balance, bounty);
        assertEq(address(escrow).balance, 0);

        // Nothing left to withdraw
        vm.expectRevert(SubtexEscrow.NothingToWithdraw.selector);
        badRunner.callWithdraw(escrow);
    }

    // 11. Reentrancy protection
    function test_ReentrancyCannotDrainFunds() public {
        // Case A: malicious runner attempts to re-enter submitVerdict on PASS
        ToggleReceiver attacker = new ToggleReceiver(true);
        uint256 bounty = 0.4 ether;
        (, uint256 total) = escrow.quote(bounty);

        vm.prank(requester);
        escrow.createCapsule{value: total}(CAP_1, bounty, _defaultDeadline(), RULE_HASH, CIPHER_HASH, address(attacker));
        attacker.configureAttack(escrow, CAP_1, false, true);

        vm.prank(arbiter);
        escrow.submitVerdict(CAP_1, true, REPORT_HASH);

        // Inner call reverted, so _send fell back cleanly to pendingWithdrawals without double payment
        assertEq(escrow.pendingWithdrawals(address(attacker)), bounty);
        assertEq(address(attacker).balance, 0);

        // Case B: malicious runner attempts to re-enter withdraw() during receive()
        attacker.configureAttack(escrow, CAP_1, true, false);
        vm.expectRevert(SubtexEscrow.TransferFailed.selector);
        attacker.callWithdraw(escrow);
        assertEq(escrow.pendingWithdrawals(address(attacker)), bounty);

        // Honest withdrawal succeeds once cleanly
        attacker.configureAttack(escrow, CAP_1, false, false);
        attacker.callWithdraw(escrow);
        assertEq(address(attacker).balance, bounty);
        assertEq(escrow.pendingWithdrawals(address(attacker)), 0);
    }

    // 12. Owner controls & Ownable2Step
    function test_OwnerOnlyAndTwoStepTransfer() public {
        vm.expectRevert();
        vm.prank(other);
        escrow.setArbiter(other);

        vm.expectRevert();
        vm.prank(other);
        escrow.setParams(100, 2 ether, 5 ether, 0.1 ether);

        vm.expectRevert();
        vm.prank(other);
        escrow.pause();

        vm.expectRevert(SubtexEscrow.ZeroAddress.selector);
        escrow.setArbiter(address(0));

        vm.expectRevert(SubtexEscrow.FeeTooHigh.selector);
        escrow.setParams(501, 2 ether, 5 ether, 0.1 ether);

        escrow.setParams(100, 2 ether, 5 ether, 0.1 ether);
        assertEq(escrow.feeBps(), 100);
        assertEq(escrow.maxBounty(), 2 ether);

        escrow.setArbiter(other);
        assertEq(escrow.arbiter(), other);

        // Ownable2Step transfer
        escrow.transferOwnership(other);
        assertEq(escrow.owner(), owner);
        assertEq(escrow.pendingOwner(), other);

        vm.prank(other);
        escrow.acceptOwnership();
        assertEq(escrow.owner(), other);
    }

    // 13. Fuzz test
    function testFuzz_PassVerdictZeroContractBalance(uint256 rawBounty) public {
        uint256 bounty = bound(rawBounty, 1, MAX_BOUNTY);
        (uint256 fee, uint256 total) = escrow.quote(bounty);

        vm.deal(requester, total);
        vm.prank(requester);
        escrow.createCapsule{value: total}(CAP_1, bounty, _defaultDeadline(), RULE_HASH, CIPHER_HASH, runner);

        uint256 runnerBefore = runner.balance;
        uint256 treasuryBefore = TREASURY.balance;

        vm.prank(arbiter);
        escrow.submitVerdict(CAP_1, true, REPORT_HASH);

        assertEq(address(escrow).balance, 0);
        assertEq(runner.balance - runnerBefore, bounty);
        assertEq(TREASURY.balance - treasuryBefore, fee);
        assertEq((runner.balance - runnerBefore) + (TREASURY.balance - treasuryBefore), total);
    }

    // 14. receive() rejects plain ETH transfers
    function test_ReceiveRejectsDirectEth() public {
        vm.expectRevert(SubtexEscrow.WrongValue.selector);
        vm.prank(requester);
        (bool ok, ) = address(escrow).call{value: 0.1 ether}("");
        ok;
    }
}
