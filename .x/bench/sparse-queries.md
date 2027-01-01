# Sparse bit vector queries

[Set API](../../lyren/std/next/succinct.md#sparse-sets) · [Source](sparse_queries.lyr) · [Dense comparison](succinct-indexes.md)

## Reproduce

Run from the repository root after `./x boot`. Each row gives the name,
elapsed nanoseconds for 65,536 queries and a check. Construction and
printing are outside the timed intervals.

```bash
set -e
lyr=$(cat .work/boot-path)
work=$(mktemp -d .work/sparse-queries.XXXXXXXX)
"$lyr" build --dialect full --memory 64 .x/bench/sparse_queries.lyr --out "$work/run"
awk '$1 == "|" && $4 ~ /^[0-9]+$/ { print $2, $4 }' .x/bench/sparse-queries.md > "$work/checks"
for i in {1..42}; do
  "$work/run" > "$work/sample-$i"
  awk 'NF == 3 { print $1, $3 }' "$work/sample-$i" | diff -u "$work/checks" -
  grep -qx 'value ()' "$work/sample-$i"
done
```

## Independent answers

All three vectors have 2²⁴ bits with 4,096 ones. Write S(i) for the low
32 bits of 2654435761 × i. For each i in [0, 4096), the sorted positions
P[i] are given by the following rules.

- Regular has P[i] = 4096 × i.
- Uneven has four positions per group. For g = i >> 2, start at
  16384 × g + (S(g) >> 19) and add (i mod 4) × (1 + (S(g + 701) >> 21)).
- Runs has 32 consecutive positions starting at each multiple of 131072.

For n from 65,536 down to one, put s = S(n) and x = s >> 8. Start each
check at zero. Accumulate 31 × check + answer modulo 2³².

- Rank counts entries of P below x. Select one reads P[s >> 20].
- For select zero, put k = s mod 16773120. Add to k the number of entries
  with P[i] − i ≤ k. This reference uses the full sorted list of gaps.
- For next and previous zero, start at x and step by +1 or −1 while the
  position belongs to P. A missing answer contributes 4294967295.

## Checks

| Batch | Check |
| --- | ---: |
| regular_rank1 | 1525555065 |
| regular_select1 | 3749285888 |
| regular_select0 | 1905957693 |
| regular_next0 | 4270776096 |
| regular_prev0 | 3108974304 |
| uneven_rank1 | 989483275 |
| uneven_select1 | 3234439192 |
| uneven_select0 | 681785007 |
| uneven_next0 | 3947166720 |
| uneven_prev0 | 3432583680 |
| runs_rank1 | 2562558396 |
| runs_select1 | 49122169 |
| runs_select0 | 4281662528 |
| runs_next0 | 1149495652 |
| runs_prev0 | 3229336580 |
