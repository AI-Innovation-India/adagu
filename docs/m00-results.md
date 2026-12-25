# M00 results: can Sarvam Vision read these documents?

Run on 2026-12-25T01:20:06.064Z.

**NO DECISION**: the photographed set is missing or incomplete (it needs 5 tickets and 3 letters)

- 4 documents were read at a time. Times include upload and polling every 2 s.
- No real documents were tested.

## Clean

| Document | Path | Principal | Date | Rate or slabs | Interest rule on back (not scored) | Seconds | Expected vs read, where wrong |
| --- | --- | --- | --- | --- | --- | --- | --- |
| T1 | extract | right | right | right | right | 15.1 |  |
| T1 | parse+chat | right | right | right | right | 5.7 |  |
| T2 | extract | right | right | right | right | 11.7 |  |
| T2 | parse+chat | right | right | right | right | 6.2 |  |
| T3 | extract | right | right | right | right | 12.1 |  |
| T3 | parse+chat | right | right | right | right | 6.3 |  |
| T4 | extract | right | right | right | right | 13.3 |  |
| T4 | parse+chat | right | right | right | right | 5.5 |  |
| T5 | extract | right | right | right | right | 17.0 |  |
| T5 | parse+chat | **wrong** | **wrong** | **wrong** | not found | 11.2 | principal: expected 36750.00, read not found; date: expected 2026-06-20, read not found; rate: expected 1.5 per_month, read not found |
| L1 | extract | right | right | right |  | 11.5 |  |
| L1 | parse+chat | right | right | **wrong** |  | 8.7 | slabs: expected 30: 13.5 per_annum; 90: 16 per_annum; 180: 20 per_annum; after: 24 per_annum, read 30: 13.5 per_annum; 90: 16 per_annum; 180: 20 per_month; after: 24 per_annum |
| L2 | extract | right | right | right |  | 14.1 |  |
| L2 | parse+chat | right | right | right |  | 6.6 |  |
| L3 | extract | right | right | right |  | 13.5 |  |
| L3 | parse+chat | right | right | right |  | 9.3 |  |

## Speed and misreads by path

| Set | Path | All right | Median s | Slowest s | Wrong by field |
| --- | --- | --- | --- | --- | --- |
| clean | extract | 8/8 | 13.4 | 17.0 | none |
| clean | parse+chat | 6/8 | 6.4 | 11.2 | principal 1, date 1, rate 1, slabs 1 |
