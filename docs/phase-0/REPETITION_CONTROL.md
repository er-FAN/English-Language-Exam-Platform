# Phase 0 — Repetition-Control & Constraint-Based Shuffle Algorithm

## 1. Three Control Layers

1. **Cross-Exam Cooldown (Per Student)**
   - Configurable globally and overridable per exam:
     - `cooldownExamCount` (default: `3` — do not repeat items seen in the student's last 3 exams).
     - `cooldownDays` (default: `30` — do not repeat items seen within the last 30 days).
   - **Pool-Exhaustion Fallback Modes** (explicitly selected per exam):
     - `warn_admin`: Abort automatic publish and list under-supplied blueprints for the admin.
     - `oldest_seen_first`: Fill remaining slots prioritizing the least-recently-seen question IDs.
     - `relax_rule`: Drop cooldown constraint sequentially (`cooldownDays → 0`, then `cooldownExamCount → 0`) while recording a warning flag on the attempt.

2. **Within-Exam Adjacency Constraint Solver**
   - Given a selected list of items for a section, find a permutation using a deterministic **seeded PRNG (Mulberry32)** such that no two consecutive items violate enabled adjacency rules:
     - `noConsecutivePassage` (keep passage groups together or prevent adjacent same passage ID)
     - `noConsecutiveSkill` (e.g., avoid `grammar → grammar`)
     - `noConsecutiveSubSkill` (e.g., avoid `conditionals → conditionals`)
     - `noConsecutiveQuestionType` (e.g., avoid `mcq → mcq` when diverse types exist)
   - **Algorithm (Greedy Most-Constrained + Bounded Backtracking/Local Repair):**
     1. Shuffle pool deterministically with `seed`.
     2. Group items into constraint buckets by `(skill, subSkill, typeKey, passageId)`.
     3. Build sequence placing from the largest remaining eligible bucket that does **not** conflict with the previous item (analogous to max-heap greedy scheduling, $O(n \log k)$).
     4. If greedy stalls (no non-conflicting candidate remains), run up to `MAX_REPAIR_SWAPS = 200` targeted 2-opt swaps that preserve already-satisfied pairs while resolving the stalled boundary.
     5. If any adjacency violation remains, **gracefully degrade** by returning the minimum-violation ordering **plus** an explicit `violations[]` diagnostic list and `satisfiable: false` flag for the admin preview.
   - **Complexity:** $O(n \log k)$ typical, bounded worst-case $O(n^2)$ with deterministic termination guaranteed (verified via `fast-check` property-based tests).

3. **Equivalent-Difficulty Exam Variants (A/B/C)**
   - Optional blueprint mode generates `k` disjoint or minimally-overlapping item sets whose summed IRT/p-value difficulty $\sum (1 - p_i)$ stays within a configurable tolerance (`±0.15` average difficulty delta across variants).
   - Within each variant, every student still receives a unique deterministic `variant_seed` for question and option order.
