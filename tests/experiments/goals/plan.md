# Plan, fixed before any attempt on the tasks held back

Tasks: 02 04 06 08 10 12 14 16 18 20. No model saw them before.
Model: one small model at low effort, no tools, a fresh context for each attempt.

Part 1. Groups A B C D E, 5 repeats, 6 checks: 250 attempts.
  A  lyr check alone
  B  goals and hypotheses as displayed today, at `?name` and at errors
  C  like B, with source names in goals, hypotheses and errors
  D  like A, with source names in errors
  E  like C, and the first answer must have an open goal
Part 2. Each distinct first answer of A-D that failed (no open goal, not E39) is
continued in A B C D, 3 repeats, 5 checks with the failed one.

Measures, in this order: laws proved within the checks, checks used (a failed attempt
counts as checks + 1), output tokens.
Comparisons: B-A (goals), D-A (names in errors), C-B (names with goals), C-A, E-A.
Part 1 pairs by task and compares task means. Part 2 pairs by start and compares start
means. Test: exact or sampled sign flips of the paired differences, two-sided.
A difference counts if p < 0.05 and it is at least half a check or 10 points of
attempts proved. Anything else is reported as no difference found.
Report apart: attempts with `axiom`, a redeclared law or definition, or a check that is
accepted while a law has no proof by its name. How often B and C used `?name`.
