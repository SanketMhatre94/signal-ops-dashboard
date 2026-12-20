# Signal · Service overview

**[Open the live dashboard](https://sanketmhatre94.github.io/signal-ops-dashboard/)**

The GitHub Pages demo uses the same interface and calculations with a [static JSON snapshot](https://sanketmhatre94.github.io/signal-ops-dashboard/api/usage.json) of the API response. Run the project locally to exercise the Java API.

A morning dashboard for eight services, covering October 1–30, 2026. Start with **Investigate search**. Its error rate went from 0.84% to 2.70% in consecutive weeks, while daily p95 rose from 598 ms on October 23 to 1,389 ms on October 30. Check recent deployments and dependency latency for that service first. The snapshot alone cannot establish a cause.

## Run

From the project root with **JDK 21** on your path, run

```sh
java Signal.java
```

Open [127.0.0.1:3000](http://127.0.0.1:3000/). Stop with Ctrl+C. The optional `PORT` environment variable changes the port. Windows users can also double-click `Start Signal.cmd`. No install step, API keys, database, or internet connection is required.

## Read the page

- Filter by service and inclusive date range. Presets end on the last date in the file.
- Use the chart tabs for requests, error rate and cost. Hover, tap or use arrow keys for daily values. Select the incomplete-day count for affected dates and services. A hollow marker indicates partial coverage and a vertical dashed line indicates unavailable data.
- Open a service to see its daily p95 trend and underlying measurements. **Reset filters** restores all services and the full date range.
- Search by name or region in the table. Select a column to sort or a row for its daily breakdown. **Export CSV** downloads cleaned daily rows for the services currently in the table. Empty cells represent unavailable fields.
- **Data notes** lists the source issues across the full dataset. The footer shows coverage for the selected filters.

## Decisions and checks

| Measure | Calculation | Full range |
| --- | --- | ---: |
| Requests | Sum of reported traffic | 44,229,319 |
| Error rate | 167,518 errors divided by 44,229,319 requests | 0.38% |
| Reported cost | Sum of usable amounts in integer cents | $16,713.25 |

Using total requests as the denominator weights each request equally. Daily averages include dates with at least one usable value. Partial dates can understate traffic and cost. The latest p95 is the value on the last selected date. Daily percentiles cannot be combined into a true period p95 from this dataset.

For each service, compare the last seven days with the seven before them. For shorter ranges use two equal windows of three to six days ending on the last selected day. Skip services with incomplete windows or undefined rates. Show the largest rise of at least **0.50 percentage points**. This is a triage heuristic chosen for the example. The badge shows the ratio of the two unrounded rates.

### Source issues

The [supplied JSON](https://hiring.id8devhub.com/datasets/service-usage.json) is preserved in `data/`. The unit of observation is one date, service and region. This snapshot has one region per service.

- **Oct 12** — removed an exact duplicate for `payments-api`.
- **Oct 19** — the extra `Payments-API` row collides with an existing lowercase record after normalization. Kept the standard spelling and excluded the conflicting 588,035 requests. The same day is missing `web-gateway`. The numbers suggest a mislabeled record, but there is no reliable identifier to confirm that. The missing day stays a gap.
- **Oct 5 and 15** — kept rows with missing p95 for `media-resize` and `auth-api`. Latency remains unavailable.
- **Oct 9** — excluded the −$130.28 search charge from cost only. It could be a credit. Confirm with billing before reconciling spend.

That leaves 239 of 240 service-days, including 238 valid cost amounts.

## Implementation

`Signal.java` loads an explicit list of files once at startup. `GET /api/usage` returns the original 241 JSON records. The browser fetches them once and runs `public/clean.js` to produce records and an audit trail. `metrics.js` calculates summaries and comparisons, `chart.js` draws SVGs, and `app.js` connects the controls to the view. For a 31 KB snapshot, local filtering keeps interactions immediate. Restart the server after editing files.

## Verify

With Node.js 20+ and JDK 21 installed, run

```sh
node --test
```

The tests use built-in libraries. They cover data conflicts, nulls, totals, traffic weighting, the alert and incomplete windows. An integration test launches Java on a temporary port and checks the API, page, static files, method restrictions and an unknown route.

For a quick manual check, filter to `web-gateway` on Oct 19. The page should show unavailable values. Switch to all services and the last seven days to see 62,655 errors.

## With more time

Replace the shared 0.50-point cutoff with service-specific error budgets. That would let the on-call lead prioritize a smaller regression on a particularly sensitive service.
