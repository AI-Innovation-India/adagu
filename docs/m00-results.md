# M00 results: can Sarvam Vision read these documents?

Run on 2026-12-25T01:21:00.089Z.

**GO**: extract: 5/5 photographed tickets, 0/0 real tickets, 3/3 letters, median 13.1 s. Winning path: extract

- 4 documents were read at a time. Times include upload and polling every 2 s.
- The photographed set is phone photos of a laptop screen showing the synthetic documents, not of printed paper.
- No real documents were tested.
- The schema and the fallback prompt were changed after a first clean run (Extract scored 5/8, the fallback 1/8). The code was then committed (7ea5cc2) before its only run on the photos.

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

## Photographed

| Document | Path | Principal | Date | Rate or slabs | Interest rule on back (not scored) | Seconds | Expected vs read, where wrong |
| --- | --- | --- | --- | --- | --- | --- | --- |
| T1 | extract | right | right | right | right | 16.0 |  |
| T1 | parse+chat | **wrong** | **wrong** | **wrong** | not found | 6.8 | principal: expected 45000.00, read not found; date: expected 2026-08-17, read not found; rate: expected 1.25 per_month, read not found |
| T2 | extract | right | right | right | right | 11.6 |  |
| T2 | parse+chat | right | right | right | right | 5.2 |  |
| T3 | extract | right | right | right | differs, read: "Interest per month. Up to 15 days = half monthly more than 15 days = full month." | 14.7 |  |
| T3 | parse+chat | right | right | right | differs, read: "Interest per month. Up to 15 days - half monthly more than 15 days - full month." | 5.7 |  |
| T4 | extract | right | right | right | right | 15.0 |  |
| T4 | parse+chat | right | right | right | right | 8.0 |  |
| T5 | extract | right | right | right | right | 16.2 |  |
| T5 | parse+chat | right | right | right | right | 7.0 |  |
| L1 | extract | right | right | right |  | 9.9 |  |
| L1 | parse+chat | right | right | right |  | 7.7 |  |
| L2 | extract | right | right | right |  | 11.3 |  |
| L2 | parse+chat | right | right | right |  | 7.7 |  |
| L3 | extract | right | right | right |  | 11.0 |  |
| L3 | parse+chat | right | right | right |  | 6.7 |  |

- T3: T3_back.jpg is very blurry, so its interest rule result is a photo problem, not a Vision miss.
- L3: The header is cut off in L3.jpg, so a missing lender name is not a misread.

## Speed and misreads by path

| Set | Path | All right | Median s | Slowest s | Wrong by field |
| --- | --- | --- | --- | --- | --- |
| clean | extract | 8/8 | 13.4 | 17.0 | none |
| clean | parse+chat | 6/8 | 6.4 | 11.2 | principal 1, date 1, rate 1, slabs 1 |
| photographed | extract | 8/8 | 13.1 | 16.2 | none |
| photographed | parse+chat | 7/8 | 6.9 | 8.0 | principal 1, date 1, rate 1 |
