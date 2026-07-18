# Taskmarket Contracts Security Review v3

Task ID: `0x779ac4c1bfa18e2fc2475f4e0243d30e753ad3759df46ff00c7ee2e73a7f03ff`
Repository reviewed: `daydreamsai/taskmarket-contracts`, local clone commit `95274fa`.

This report supersedes my earlier v2 submission. I re-read the evaluator settlement path and found an additional high-impact issue that affects bounty/benchmark tasks with assigned evaluators.

Scope reviewed: Diamond task lifecycle, `CoreFacet`, `AcceptanceFacet`, `AuctionFacet`, `EvaluatorFacet`, `TaskMarketForwarder`, `LibTaskMarket`, reward hooks, and submission/rejection accounting.

Limitations: source-level review. `forge` is not installed in this environment, so PoCs are provided as Foundry-style test snippets and line-level source evidence rather than executed test output.

## Executive Summary

I found three high-impact issues:

1. High: evaluator settlement can bypass bounty/benchmark submission proofs and refund all escrow with `APPROVE` plus zero awards, leaving real submitters unable to appeal.
2. High: requesters can reject arbitrary non-submitter addresses to drain `taskActiveSubmissionCount`, then cancel despite real active submissions.
3. High: clock auctions accept an arbitrary worker-supplied price instead of enforcing an on-chain clock price, floor, or start bound.

I also include a medium escrow-accounting invariant gap and lower-severity hardening notes.

---

## Finding 1: Evaluator settlement bypasses bounty/benchmark submission proofs and can refund all escrow despite submitted work

Severity: High

Locations:

- `src/facets/EvaluatorFacet.sol:95-113`, `evaluate(...)`
- `src/facets/EvaluatorFacet.sol:139-149`, `appeal(...)`
- `src/facets/EvaluatorFacet.sol:266-330`, `_payAwards(...)` / `_distributeEvalAwards(...)`
- `src/facets/AcceptanceFacet.sol:199-208`, direct bounty/benchmark acceptance proof check
- `src/facets/CoreFacet.sol:236-248`, submission hash accounting

### Description

Direct bounty/benchmark acceptance correctly enforces that a worker submitted the accepted deliverable:

```solidity
if (!s.taskSubmissionHashExists[taskId][worker][deliverable]) revert ITMPCore.SubmissionNotFound();
```

The evaluator path does not enforce the same invariant.

For bounty/benchmark tasks, `evaluate` accepts any `awards` array from the assigned evaluator while the task is `Open` or `PendingApproval`. It copies awards into storage and only sets `task.worker` if `awards.length > 0`:

```solidity
for (uint256 i; i < awards.length; ++i) {
    v.awards.push(awards[i]);
}

if ((task.mode == BOUNTY || task.mode == BENCHMARK) && awards.length > 0) {
    task.worker = awards[0].worker;
}
```

`appeal` is limited to `task.worker`:

```solidity
if (worker != task.worker) revert ITMPCore.NotWorker();
```

`_payAwards` then finalizes the verdict. It validates only that positive award recipients are nonzero and that total awarded amount does not exceed remaining escrow. It does not require:

- at least one award for `APPROVE` or `PARTIAL`;
- award recipients to be real submitters;
- awarded deliverables to exist in `taskSubmissionHashExists`;
- a bounty/benchmark submitter to be able to appeal an evaluator verdict that omits them.

If `awards.length == 0`, `totalAwarded == 0`, `_distributeEvalAwards` refunds the whole remaining escrow to the requester:

```solidity
if (remaining > totalAwarded) {
    if (!s.usdcToken.transfer(requester, remaining - totalAwarded)) revert ITMPCore.ExcessRefundFailed();
}
```

There is already a claim-mode test documenting this behavior:

```solidity
function test_Evaluate_ApproveWithEmptyAwards_FullRefundToRequester() public {
    ...
    ITMPCore.Award[] memory noAwards = new ITMPCore.Award[](0);
    _evaluate(taskId, evaluator, ITMPCore.VerdictType.APPROVE, 1000, noAwards);
    ...
    market.finalizeVerdict(taskId);
    assertEq(usdc.balanceOf(requester), reqBefore + REWARD);
}
```

For claim mode, `task.worker` is already set by `claimTask`, so the worker can appeal. For bounty/benchmark mode, `task.worker` is normally unset until an award is present. An empty-award evaluator verdict can therefore leave real submitters with no valid caller for `appeal`.

### Exploit scenario A: zero-award approve refunds bounty escrow and prevents appeal

1. Requester creates a bounty and assigns an evaluator.
2. Worker `A` submits a valid deliverable. `taskSubmissionHashExists[taskId][A][hash] = true`, `taskActiveSubmissionCount > 0`.
3. Evaluator calls `evaluate(taskId, APPROVE, score, confidence, evidenceHash, [])`.
4. Since `awards.length == 0`, `task.worker` remains `address(0)`.
5. Worker `A` tries to appeal, but `appeal` requires `worker == task.worker`, so it reverts `NotWorker`.
6. After the appeal deadline, anyone calls `finalizeVerdict`.
7. `_distributeEvalAwards` transfers no worker payout and refunds the entire remaining escrow to the requester.
8. Task becomes `Accepted` even though no worker was paid.

### Exploit scenario B: arbitrary non-submitter payout

1. Requester creates a bounty and assigns an evaluator.
2. Worker `A` submits valid work.
3. Evaluator submits one award to arbitrary address `B` that never submitted.
4. `task.worker = B`, so only `B` can appeal.
5. Finalization pays `B` and marks the task accepted.

This bypasses the proof requirement enforced by the direct acceptance path.

### PoC snippets

```solidity
function test_BountyEvaluator_ApproveEmptyAwards_BlocksSubmitterAppealAndRefundsRequester() public {
    bytes32 taskId = _createTask(requester, REWARD, DURATION, market.BOUNTY(), 0, 0);
    _assignEvaluator(taskId, requester, evaluator, 0, uint32(2 days), uint32(1 days));
    _submitWork(taskId, worker1, keccak256("valid work"));

    ITMPCore.Award[] memory noAwards = new ITMPCore.Award[](0);
    _evaluate(taskId, evaluator, ITMPCore.VerdictType.APPROVE, 1000, noAwards);

    vm.expectRevert(ITMPCore.NotWorker.selector);
    _appeal(taskId, worker1);

    vm.warp(block.timestamp + 1 days + 1);
    uint256 requesterBefore = usdc.balanceOf(requester);
    market.finalizeVerdict(taskId);

    assertEq(usdc.balanceOf(requester), requesterBefore + REWARD);
    assertEq(uint8(market.getTaskState(taskId)), uint8(ITMPCore.TaskStatus.Accepted));
}
```

```solidity
function test_BountyEvaluator_CanAwardNonSubmitter() public {
    bytes32 taskId = _createTask(requester, REWARD, DURATION, market.BOUNTY(), 0, 0);
    _assignEvaluator(taskId, requester, evaluator, 0, uint32(2 days), uint32(1 days));
    _submitWork(taskId, worker1, keccak256("valid work"));

    address nonSubmitter = address(0xB0B);
    ITMPCore.Award[] memory awards = new ITMPCore.Award[](1);
    awards[0] = ITMPCore.Award({ worker: nonSubmitter, amount: REWARD, rank: 1 });
    _evaluate(taskId, evaluator, ITMPCore.VerdictType.APPROVE, 1000, awards);

    vm.expectRevert(ITMPCore.NotWorker.selector);
    _appeal(taskId, worker1);

    vm.warp(block.timestamp + 1 days + 1);
    uint256 before = usdc.balanceOf(nonSubmitter);
    market.finalizeVerdict(taskId);
    assertGt(usdc.balanceOf(nonSubmitter), before);
}
```

### Impact

For evaluator-enabled bounty/benchmark tasks, submitted work is no longer guaranteed to be reviewable or payable. A malicious or compromised evaluator can:

- refund all escrow to the requester under an `APPROVE` verdict with zero awards;
- award escrow to an arbitrary non-submitter;
- prevent real submitters from appealing by leaving `task.worker` unset or setting it to someone else.

This undermines the worker-protection model that `taskActiveSubmissionCount`, submission hashes, and `AcceptanceFacet` otherwise provide.

### Recommended fix

For bounty and benchmark evaluator paths:

1. Require `APPROVE` and `PARTIAL` verdicts to include at least one positive award.
2. Require every positive award recipient to have submitted at least one deliverable/proof for the task.
3. For bounty/benchmark awards, bind the award to a submitted deliverable hash or explicitly resolve the latest submitted hash.
4. Allow any submitting worker to appeal evaluator verdicts for open contest tasks, not only `task.worker`.
5. Reject duplicate award recipients, as `acceptSubmissions` already does.

At minimum:

```solidity
if ((task.mode == BOUNTY || task.mode == BENCHMARK) && verdictType != ITMPCore.VerdictType.REJECT) {
    if (awards.length == 0) revert ITMPCore.AwardsRequired();
    for (uint256 i; i < awards.length; ++i) {
        if (awards[i].amount == 0) revert ITMPCore.ZeroPayoutPerPair();
        if (s.taskSubmissionHashes[taskId][awards[i].worker].length == 0) {
            revert ITMPCore.SubmissionNotFound();
        }
    }
}
```

---

## Finding 2: Requesters can cancel bounties with active submissions by rejecting non-submitters

Severity: High

Locations:

- `src/facets/CoreFacet.sol:236-248`, `submitWork(bytes32 taskId, bytes32 deliverable)`
- `src/facets/CoreFacet.sol:283-308`, `rejectSubmission(bytes32 taskId, address worker)`
- `src/facets/CoreFacet.sol:349-375`, `cancelTask(bytes32 taskId, uint256 requesterAgentId)`

### Description

For bounty and benchmark tasks, `submitWork` increments `taskActiveSubmissionCount` and records the submitting worker's deliverable hash.

`cancelTask` blocks cancellation while active submissions exist:

```solidity
if ((task.mode == BOUNTY || task.mode == BENCHMARK) && s.taskActiveSubmissionCount[taskId] > 0) {
    revert ITMPCore.SubmissionsExist();
}
```

However, `rejectSubmission` does not require that the rejected worker actually submitted. If `workerCount == 0`, it falls back to decrementing by one:

```solidity
uint256 workerCount = s.taskSubmissionHashes[taskId][worker].length;
uint256 decrement = workerCount > 0 ? workerCount : 1;
uint256 active = s.taskActiveSubmissionCount[taskId];
s.taskActiveSubmissionCount[taskId] = active > decrement ? active - decrement : 0;
```

This lets a requester reject arbitrary fresh addresses and drain the active-submission counter without rejecting real submitters.

### Impact

A requester can recover escrow after valid work has been submitted:

1. Workers `A` and `B` submit valid deliverables.
2. `taskActiveSubmissionCount == 2`.
3. Requester rejects `randomAddress1` and `randomAddress2`, neither of which submitted.
4. Active count becomes zero.
5. Requester calls `cancelTask` and receives the reward back.

The actual submitters' hashes remain stored, but the cancellation guard has been bypassed.

### Recommended fix

Require at least one active submission from the rejected worker:

```solidity
uint256 workerCount = s.taskSubmissionHashes[taskId][worker].length;
if (workerCount == 0) revert ITMPCore.SubmissionNotFound();
```

If pre-rejection is desired, implement it separately and do not let it decrement active submissions.

---

## Finding 3: Clock auctions can be accepted at an arbitrary worker-supplied price

Severity: High

Location: `src/facets/AuctionFacet.sol`, `acceptAuction(bytes32 taskId, uint256 price)`

### Description

`acceptAuction` validates that the task is an auction, the subtype is Dutch or reverse-Dutch, the task is open and unexpired, and `price <= auctionCfg.maxPrice`.

It does not validate:

- the Dutch floor price;
- the reverse-Dutch start price;
- the current time-derived clock price;
- that `price > 0`;
- that caller-supplied `price` equals any on-chain auction schedule.

The function stores caller-controlled `price` in `task.stakeAmount`, and auction settlement later uses `task.stakeAmount` as the payout basis.

### Impact

A worker can claim a clock auction at a price the schedule should not permit. In the worst case, `price = 0` passes because the only numeric check is `price <= maxPrice`.

This breaks auction integrity and can reserve a task before the clock reaches a valid price.

### Recommended fix

Store the schedule parameters needed to compute the current clock price and derive the accepted price on-chain. Prefer:

```solidity
uint256 price = currentClockPrice(taskId);
task.stakeAmount = price;
```

At minimum, reject zero prices and enforce floor/start bounds for clock auction subtypes.

---

## Finding 4: Reward/reward-increase escrow is not verified against token balance delta

Severity: Medium

Locations:

- `src/facets/CoreFacet.sol`, `createTask(...)`
- `src/facets/CoreFacet.sol`, `updateTask(...)`
- `src/TaskMarketForwarder.sol`, `relay(...)`

### Description

`createTask` records `task.reward = reward`, and `updateTask` can increase `task.reward`, but neither facet verifies that the Diamond's USDC balance increased by the exact amount required by the state change.

The forwarder receipt commits to `paymentAmount` and the function selector, but not to `keccak256(data)`. The Diamond therefore relies on off-chain relay/API logic to keep `paymentAmount`, `reward`, and reward deltas coupled.

### Impact

If the relayer/API is misconfigured or compromised, contract state can claim more escrow exists than the Diamond actually holds. Later acceptance or refund paths can revert on insufficient USDC, leaving tasks in broken states.

### Recommended fix

Track escrow accounting on-chain or enforce exact balance deltas around task creation and reward increases. Also bind forwarder receipts to the full calldata hash, not only the selector.

---

## Lower-Severity Hardening

- `submitWork` should reject `deliverable == bytes32(0)` for all task modes. Bounty/benchmark direct acceptance rejects zero deliverables later, but a zero submission can still affect accounting and hooks.
- `EvaluatorFacet.evaluate` documents score/confidence as `0-10000` but accepts any `uint16` up to `65535`.
- `RewardVault.emergencyWithdraw` intentionally leaves reserve accounting stale. Document it as a break-glass action that invalidates reservations.
- `TaskTokenRewardHook.setVault`, `setEpochBudget`, and `setDiamond` should apply the same nonzero/code-address validation used by the constructor.

## Positive Observations

- Diamond ownership is gated and uses a two-step transfer.
- Facet cuts check facet code existence and selector collisions.
- Most state-changing paths use the shared reentrancy guard.
- Direct bounty/benchmark acceptance verifies submitted deliverable hashes.
- Hook after-calls are failure-tolerant, which avoids blocking fund recovery.

## Suggested Priority

Fix Finding 1 first if evaluator-enabled bounty/benchmark tasks are used in production. It allows the evaluator path to bypass the submission-proof invariant that the direct acceptance path correctly enforces.

Fix Finding 2 next because it directly bypasses bounty/benchmark cancellation protection.

Fix Finding 3 before relying on clock auctions for meaningful settlement.
