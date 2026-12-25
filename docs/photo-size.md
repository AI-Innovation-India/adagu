# Photo size sent for reading

Run on 25 December 2026. The 13 photos in `data/samples/photos/` were shrunk by the app's own `shrink` in Chrome, then read with `npm run eval:vision -- --photos=DIR` (Extract only, the call the app makes). A document counts as right when its principal, date and rate or slabs all match the answer key.

| Longest side, JPEG quality | Runs | Tickets | Letters | Size per photo |
| --- | --- | --- | --- | --- |
| 1600 px, 0.8 | 1 | **4/5** | 3/3 | 241 to 442 KB |
| **1700 px, 0.8 (used)** | 3 | 5/5 each run | 3/3 each run | 288 to 499 KB |
| 1800 px, 0.8 | 1 | 5/5 | 3/3 | 332 to 592 KB |
| 2000 px, 0.8 | 1 | 5/5 | 3/3 | 405 to 750 KB |

- At 1600 px, T3's rate unit was read as "P.N." instead of "P.M.".
- Before this the app sent 2000 px at quality 0.85, 493 to 880 KB a photo.
- Shop names are not scored. They came back differently spelled, in Tamil instead of English, or not at all in some runs. The person checks every field before any figure is shown.
- These are photos of a laptop screen from one phone, not of printed paper, so real tickets may need a different size.
