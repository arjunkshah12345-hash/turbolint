# Taskmarket Contracts Security Review v2

Task ID: `0x779ac4c1bfa18e2fc2475f4e0243d30e753ad3759df46ff00c7ee2e73a7f03ff`
Repository reviewed: `daydreamsai/taskmarket-contracts`, cloned default branch on 2026-07-18.
This report supersedes my earlier submission `adccbe3c-b790-4942-b042-6f9fa7885cd6`.

Scope reviewed: Diamond proxy routing and ownership, `CoreFacet`, `AcceptanceFacet`, `AuctionFacet`, `EvaluatorFacet`, `AdminFacet`, `TaskMarketForwarder`, `LibTaskMarket`, `RewardVault`, `EpochBudget`, and `TaskTokenRewardHook`.

Limitations: source-level review only. `forge` was not available in the review environment, so I could not run the Foundry test suite.

## Executive Summary

I found two high-impact contract-level issues:

1. High: requesters can reject arbitrary non-submitter addresses to reduce `taskActiveSubmissionCount`, then cancel a bounty/benchmark and reclaim escrow while real submissions remain unrejected.
2. High: clock-auction acceptance trusts an arbitrary worker-supplied price instead of enforcing the on-chain clock price, floor, or start bounds.

I also found a medium escrow-accounting invariant gap and several lower-severity hardening issues.

---

## Finding 1: Requesters can cancel bounties with active submissions by rejecting non-submitters

Severity: High

Locations:

- `src/facets/CoreFacet.sol`, `submitWork(bytes32 taskId, bytes32 deliverable)`
- `src/facets/CoreFacet.sol`, `rejectSubmission(bytes32 taskId, address worker)`
- `src/facets/CoreFacet.sol`, `cancelTask(bytes32 taskId, uint256 requesterAgentId)`

### Description

For bounty and benchmark tasks, `submitWork` increments `s.taskActiveSubmissionCount[taskId]` for every submission and sets `s.taskHasSubmissions[taskId] = true`.

`cancelTask` blocks requester cancellation while `taskActiveSubmissionCount > 0`, which is intended to prevent a requester from reclaiming escrow after workers have submitted work.

However, `rejectSubmission` does not verify that the `worker` being rejected has ever submitted. If the address has no submission history, this branch still decrements the active count by one:

```solidity
uint256 workerCount = s.taskSubmissionHashes[taskId][worker].length;
uint256 decrement = workerCount > 0 ? workerCount : 1;
uint256 active = s.taskActiveSubmissionCount[taskId];
s.taskActiveSubmissionCount[taskId] = active > decrement ? active - decrement : 0;
```

The only blockers are:

- `s.taskRejectedWorkers[taskId][worker]` must be false;
- `s.taskActiveSubmissionCount[taskId]` must be nonzero.

That means the requester can reject arbitrary fresh addresses that never submitted and drain the active-submission counter without rejecting the actual submitters.

### Exploit scenario

1. Requester creates a bounty with reward escrow.
2. Workers `A` and `B` submit valid deliverables.
3. `taskActiveSubmissionCount == 2`, so direct cancellation is blocked.
4. Requester calls `rejectSubmission(taskId, randomAddress1)`.
5. Because `randomAddress1` has no submissions, `workerCount == 0`, but the fallback decrement still reduces the active count to 1.
6. Requester calls `rejectSubmission(taskId, randomAddress2)`.
7. Active count becomes 0 even though workers `A` and `B` were never rejected.
8. Requester calls `cancelTask` and receives the full task reward back.

The actual workers' submitted hashes still exist in `taskSubmissionHashes`, but the only cancellation guard has been bypassed.

### Impact

The intended worker protection for bounty/benchmark tasks can be bypassed. A requester can recover escrow after valid work has been submitted, without selecting a winner and without rejecting the real submitters.

This is a direct escrow-integrity issue for open contest modes. It also makes `taskHasSubmissions` mostly reputational rather than protective once the active counter can be manipulated with arbitrary addresses.

### Recommended fix

Require that the rejected worker has at least one active submission before decrementing:

```solidity
uint256 workerCount = s.taskSubmissionHashes[taskId][worker].length;
if (workerCount == 0) revert ITMPCore.SubmissionNotFound();
```

If pre-rejection is a desired feature, separate it from active-submission rejection. For example:

- `preRejectWorker(taskId, worker)` should only mark a future worker as rejected and must not decrement `taskActiveSubmissionCount`.
- `rejectSubmission(taskId, worker)` should require existing submissions and decrement only those submissions.

Also consider tracking per-worker active submission counts separately, so repeated rejection cannot be approximated from historical submission array length.

---

## Finding 2: Clock auctions can be accepted at an arbitrary worker-supplied price

Severity: High

Location: `src/facets/AuctionFacet.sol`, `acceptAuction(bytes32 taskId, uint256 price)`

### Description

`acceptAuction` validates that:

- the task exists;
- the mode is auction;
- the subtype is Dutch or reverse-Dutch;
- the task is open and unexpired;
- `price <= auctionCfg.maxPrice`.

It does not validate:

- the Dutch auction floor price;
- the reverse-Dutch start price;
- the current time-derived auction price;
- that `price` equals or is bounded by the current clock price;
- that `price > 0`.

The function then stores the caller-controlled price:

```solidity
task.worker = worker;
task.stakeAmount = price;
task.status = ITMPCore.TaskStatus.Claimed;
```

Later, auction settlement uses `task.stakeAmount` as the payout basis.

### Impact

A worker can claim a clock auction at a price the schedule should not permit. In the worst case, `price = 0` passes because the only numeric check is `price <= maxPrice`.

This breaks auction integrity and can reserve the task before the clock reaches a valid price. If an off-chain API currently prevents this, the on-chain settlement contract still does not enforce the auction rule it exposes.

### Recommended fix

Store the start price, floor price, and schedule parameters needed to compute the current clock price on-chain. In `acceptAuction`, derive the valid price from `block.timestamp` and enforce it.

At minimum:

- reject `price == 0`;
- reject Dutch prices below the floor;
- reject reverse-Dutch prices below the configured/current start;
- include tests for accepting before, at, and after each clock boundary.

The stronger design is to remove caller-controlled `price` entirely and set `task.stakeAmount = currentClockPrice(taskId)`.

---

## Finding 3: Reward/reward-increase escrow is not verified against token balance delta

Severity: Medium

Locations:

- `src/facets/CoreFacet.sol`, `createTask(...)`
- `src/facets/CoreFacet.sol`, `updateTask(...)`
- `src/TaskMarketForwarder.sol`, `relay(...)`

### Description

`createTask` records `task.reward = reward` based on calldata. The comment states the reward must already have been transferred to the Diamond by the forwarder, but the facet does not verify that the USDC balance increased by `reward`.

`updateTask` can increase `task.reward`, but it similarly does not verify that the exact increase was funded in the same transaction.

The forwarder receipt commits to `paymentAmount` and the function selector, but not to `keccak256(data)`. The Diamond therefore relies on trusted off-chain relay/API logic to keep `paymentAmount`, `reward`, and reward deltas coupled.

### Impact

If the relayer/API is misconfigured or compromised, contract state can claim more escrow exists than the Diamond actually holds. Later acceptance or refund paths can revert on insufficient USDC, leaving tasks in broken states.

This is not an arbitrary EOA exploit if the relayer is perfect. It is still an avoidable contract invariant gap in the settlement layer.

### Recommended fix

Make escrow accounting explicit on-chain:

- track total outstanding escrow in `AppStorage`;
- require exact balance deltas for task creation and reward increases;
- reject reward increases unless the delta was funded in the same transaction;
- bind the forwarder receipt to `keccak256(data)` rather than only the selector.

---

## Finding 4: Zero deliverable hashes can create unacceptible or ambiguous submissions

Severity: Low to Medium

Location: `src/facets/CoreFacet.sol`, `submitWork(bytes32 taskId, bytes32 deliverable)`

### Description

`submitWork` does not reject `deliverable == bytes32(0)`.

For bounty/benchmark tasks, this increments active-submission accounting and stores a zero hash, but `AcceptanceFacet._validateAcceptSubmission` rejects zero deliverables with `DeliverableRequired()`. A zero-hash submission can therefore contribute to cancellation/refund blocking while being impossible to accept through the normal bounty/benchmark acceptance path.

For claim/pitch/auction paths, zero is also the sentinel value used by `DeliverableAlreadySet()`. Allowing zero as a submitted deliverable makes the state ambiguous and can allow repeated "submissions" that leave `task.deliverable` equal to the unset sentinel.

### Impact

This increases griefing and accounting risk around submission handling. Combined with the rejection-counter bug above, it makes the submission lifecycle easier to manipulate.

### Recommended fix

Reject zero deliverables at the start of `submitWork`:

```solidity
if (deliverable == bytes32(0)) revert ITMPCore.DeliverableRequired();
```

Use a distinct error if desired, but the existing `DeliverableRequired` semantic fits.

---

## Finding 5: Evaluator score and confidence bounds are documented but not enforced

Severity: Low

Location: `src/facets/EvaluatorFacet.sol`, `evaluate(...)`

### Description

The NatSpec for `evaluate` defines `score` and `confidence` as values from 0 to 10000. The function writes both values directly into storage without checking the upper bound:

```solidity
v.score = score;
v.confidence = confidence;
```

Because both parameters are `uint16`, callers can submit values up to 65535.

### Impact

This can corrupt downstream scoring, analytics, or reputation consumers that assume the documented 0-10000 range. It is not a direct escrow loss by itself.

### Recommended fix

Add explicit bounds:

```solidity
if (score > 10000 || confidence > 10000) revert ITMPCore.ScoreOutOfRange();
```

---

## Hardening Notes

`RewardVault.emergencyWithdraw` transfers the full token balance while leaving `totalReserved` and per-task reserve accounting untouched. If this is intentional, document it as a break-glass action that invalidates existing reservations.

`TaskTokenRewardHook.setVault`, `setEpochBudget`, and `setDiamond` should apply the same zero/code validation used at construction time. A mistaken owner update can otherwise point the hook at an EOA or zero address and break reward delivery.

## Positive Observations

- Diamond ownership is owner-gated and uses two-step transfer.
- Facet cuts check facet code existence and selector collisions.
- Most state-mutating paths use the shared reentrancy guard.
- Bounty/benchmark acceptance verifies that accepted nonzero deliverables were committed by the worker.
- Hook `on*` paths are failure-tolerant, avoiding unnecessary fund-recovery blockage.
- The reward hook has regression coverage for several prior reservation-release bugs.

## Suggested Priority

Fix Finding 1 first because it directly bypasses bounty/benchmark worker protection and can let requesters reclaim escrow despite active real submissions.

Fix Finding 2 next because auction pricing must be enforced by the settlement contract.

Then tighten escrow accounting and zero-deliverable validation to preserve simpler, auditable invariants across the rest of the lifecycle.
