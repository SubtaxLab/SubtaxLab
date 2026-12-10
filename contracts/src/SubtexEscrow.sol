// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";

/// @title SubtexEscrow — pay-on-pass escrow for sealed capsules
/// @notice Bounty + fee are held here. PASS: bounty -> runner, fee -> treasury.
///         FAIL / cancel / expiry: everything back to the requester.
contract SubtexEscrow is Ownable2Step, ReentrancyGuard, Pausable {
    enum Status { None, Sealed, Matched, Passed, Failed, Refunded }

    struct Capsule {
        address requester;
        address runner;
        uint128 bounty;
        uint128 fee;
        uint64  deadline;
        Status  status;
        bytes32 ruleHash;
        bytes32 cipherHash;
    }

    uint16  public constant MAX_FEE_BPS = 500;      // hard cap 5%
    uint64  public constant GRACE = 3 days;         // arbiter window after deadline
    uint64  public constant STUDIO_PERIOD = 30 days;

    address payable public immutable treasury;
    address public arbiter;
    uint16  public feeBps;
    uint256 public maxBounty;
    uint256 public studioMaxBounty;
    uint256 public studioPrice;

    mapping(bytes32 => Capsule) public capsules;
    mapping(address => uint256) public pendingWithdrawals;
    mapping(address => uint64)  public studioUntil;

    event CapsuleSealed(bytes32 indexed id, address indexed requester, address indexed runner, uint256 bounty, uint256 fee, uint64 deadline, bytes32 ruleHash, bytes32 cipherHash);
    event RunnerApplied(bytes32 indexed id, address indexed runner);
    event RunnerAssigned(bytes32 indexed id, address indexed runner);
    event VerdictSubmitted(bytes32 indexed id, bool passed, bytes32 reportHash);
    event Refunded(bytes32 indexed id, address indexed requester, uint256 amount);
    event Paid(address indexed to, uint256 amount, bool pushed);
    event RunnerRegistered(address indexed runner, string handle);
    event StudioPurchased(address indexed buyer, uint64 until, uint256 price);
    event ArbiterChanged(address indexed arbiter);
    event ParamsChanged(uint16 feeBps, uint256 maxBounty, uint256 studioMaxBounty, uint256 studioPrice);

    error AlreadyExists(); error NotFound(); error BadBounty(); error BadDeadline();
    error WrongValue(); error NotAllowed(); error BadState(); error TooEarly(); error TooLate();
    error ZeroAddress(); error FeeTooHigh(); error NothingToWithdraw(); error TransferFailed();

    modifier onlyArbiter() { if (msg.sender != arbiter) revert NotAllowed(); _; }

    constructor(
        address payable _treasury,
        address _arbiter,
        uint16 _feeBps,
        uint256 _maxBounty,
        uint256 _studioMaxBounty,
        uint256 _studioPrice
    ) Ownable(msg.sender) {
        if (_treasury == address(0) || _arbiter == address(0)) revert ZeroAddress();
        if (_feeBps > MAX_FEE_BPS) revert FeeTooHigh();
        treasury = _treasury;
        arbiter = _arbiter;
        feeBps = _feeBps;
        maxBounty = _maxBounty;
        studioMaxBounty = _studioMaxBounty;
        studioPrice = _studioPrice;
    }

    // ---------- views ----------
    function quote(uint256 bounty) public view returns (uint256 fee, uint256 total) {
        fee = (bounty * feeBps) / 10_000;
        total = bounty + fee;
    }

    function bountyCap(address user) public view returns (uint256) {
        return studioUntil[user] >= block.timestamp ? studioMaxBounty : maxBounty;
    }

    // ---------- requester ----------
    function createCapsule(
        bytes32 id, uint256 bounty, uint64 deadline,
        bytes32 ruleHash, bytes32 cipherHash, address runner
    ) external payable whenNotPaused nonReentrant {
        if (capsules[id].status != Status.None) revert AlreadyExists();
        if (bounty == 0 || bounty > bountyCap(msg.sender) || bounty > type(uint128).max) revert BadBounty();
        if (deadline <= block.timestamp + 1 hours || deadline > block.timestamp + 30 days) revert BadDeadline();
        (uint256 fee, uint256 total) = quote(bounty);
        if (msg.value != total) revert WrongValue();
        if (runner == msg.sender) revert NotAllowed();

        capsules[id] = Capsule({
            requester: msg.sender,
            runner: runner,
            bounty: uint128(bounty),
            fee: uint128(fee),
            deadline: deadline,
            status: runner == address(0) ? Status.Sealed : Status.Matched,
            ruleHash: ruleHash,
            cipherHash: cipherHash
        });
        emit CapsuleSealed(id, msg.sender, runner, bounty, fee, deadline, ruleHash, cipherHash);
        if (runner != address(0)) emit RunnerAssigned(id, runner);
    }

    function assignRunner(bytes32 id, address runner) external whenNotPaused {
        Capsule storage c = capsules[id];
        if (c.status == Status.None) revert NotFound();
        if (msg.sender != c.requester && msg.sender != arbiter) revert NotAllowed();
        if (c.status != Status.Sealed) revert BadState();
        if (runner == address(0)) revert ZeroAddress();
        if (runner == c.requester) revert NotAllowed();
        if (block.timestamp >= c.deadline) revert TooLate();
        c.runner = runner;
        c.status = Status.Matched;
        emit RunnerAssigned(id, runner);
    }

    /// Requester cancels before any runner is assigned: full refund.
    function cancel(bytes32 id) external nonReentrant {
        Capsule storage c = capsules[id];
        if (msg.sender != c.requester) revert NotAllowed();
        if (c.status != Status.Sealed) revert BadState();
        _refund(id, c);
    }

    /// No verdict before deadline + GRACE: requester takes everything back.
    function refundExpired(bytes32 id) external nonReentrant {
        Capsule storage c = capsules[id];
        if (msg.sender != c.requester) revert NotAllowed();
        if (c.status != Status.Sealed && c.status != Status.Matched) revert BadState();
        if (block.timestamp <= uint256(c.deadline) + GRACE) revert TooEarly();
        _refund(id, c);
    }

    // ---------- runner ----------
    function registerRunner(string calldata handle) external {
        uint256 len = bytes(handle).length;
        if (len < 3 || len > 20) revert NotAllowed();
        emit RunnerRegistered(msg.sender, handle);
    }

    function applyToRun(bytes32 id) external whenNotPaused {
        Capsule storage c = capsules[id];
        if (c.status != Status.Sealed) revert BadState();
        if (msg.sender == c.requester) revert NotAllowed();
        if (block.timestamp >= c.deadline) revert TooLate();
        emit RunnerApplied(id, msg.sender);
    }

    // ---------- arbiter ----------
    function submitVerdict(bytes32 id, bool passed, bytes32 reportHash) external onlyArbiter nonReentrant {
        Capsule storage c = capsules[id];
        if (c.status != Status.Matched) revert BadState();
        if (block.timestamp > uint256(c.deadline) + GRACE) revert TooLate();

        emit VerdictSubmitted(id, passed, reportHash);
        if (passed) {
            c.status = Status.Passed;
            uint256 bounty = c.bounty;
            uint256 fee = c.fee;
            _send(payable(c.runner), bounty);
            if (fee > 0) _send(treasury, fee);
        } else {
            c.status = Status.Failed;
            uint256 amount = uint256(c.bounty) + uint256(c.fee);
            emit Refunded(id, c.requester, amount);
            _send(payable(c.requester), amount);
        }
    }

    // ---------- purchases (100% to treasury) ----------
    function purchaseStudio() external payable whenNotPaused nonReentrant {
        if (studioPrice == 0 || msg.value != studioPrice) revert WrongValue();
        uint64 start = studioUntil[msg.sender] > block.timestamp ? studioUntil[msg.sender] : uint64(block.timestamp);
        uint64 until = start + STUDIO_PERIOD;
        studioUntil[msg.sender] = until;
        emit StudioPurchased(msg.sender, until, msg.value);
        (bool ok, ) = treasury.call{value: msg.value}("");
        if (!ok) revert TransferFailed();
    }

    // ---------- withdrawals (fallback if a push failed) ----------
    function withdraw() external nonReentrant {
        uint256 amount = pendingWithdrawals[msg.sender];
        if (amount == 0) revert NothingToWithdraw();
        pendingWithdrawals[msg.sender] = 0;
        (bool ok, ) = payable(msg.sender).call{value: amount}("");
        if (!ok) revert TransferFailed();
        emit Paid(msg.sender, amount, true);
    }

    // ---------- owner ----------
    function setArbiter(address a) external onlyOwner {
        if (a == address(0)) revert ZeroAddress();
        arbiter = a;
        emit ArbiterChanged(a);
    }

    function setParams(uint16 _feeBps, uint256 _maxBounty, uint256 _studioMaxBounty, uint256 _studioPrice) external onlyOwner {
        if (_feeBps > MAX_FEE_BPS) revert FeeTooHigh();
        feeBps = _feeBps;
        maxBounty = _maxBounty;
        studioMaxBounty = _studioMaxBounty;
        studioPrice = _studioPrice;
        emit ParamsChanged(_feeBps, _maxBounty, _studioMaxBounty, _studioPrice);
    }

    function pause() external onlyOwner { _pause(); }
    function unpause() external onlyOwner { _unpause(); }

    // ---------- internal ----------
    function _refund(bytes32 id, Capsule storage c) private {
        c.status = Status.Refunded;
        uint256 amount = uint256(c.bounty) + uint256(c.fee);
        emit Refunded(id, c.requester, amount);
        _send(payable(c.requester), amount);
    }

    /// Push payment; if the receiver rejects it, keep it claimable via withdraw().
    function _send(address payable to, uint256 amount) private {
        if (amount == 0) return;
        (bool ok, ) = to.call{value: amount, gas: 50_000}("");
        if (ok) {
            emit Paid(to, amount, true);
        } else {
            pendingWithdrawals[to] += amount;
            emit Paid(to, amount, false);
        }
    }

    receive() external payable { revert WrongValue(); }
}
