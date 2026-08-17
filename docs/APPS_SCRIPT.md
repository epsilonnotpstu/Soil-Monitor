# The Google Apps Script API

The script is **already deployed and the firmware depends on it**. It is treated
as a fixed external API and is not rewritten from this codebase. One branch is
added to it — `action=calibration` — and that is the only change.

## Secrets do not live in `Code.gs`

`apps-script/Code.gs` is committed to a **public** repository, so the sheet id
and token are read from Script Properties at runtime rather than written into the
file:

**Apps Script editor → Project Settings → Script Properties → Add**

| Property | Value |
|---|---|
| `SHEET_ID` | The spreadsheet id from its URL |
| `API_TOKEN` | A long random string — `openssl rand -base64 32` |

The same token goes in Vercel as `APPS_SCRIPT_TOKEN` and in local `.env.local`.

> **If a token has ever been committed, rotate it.** Removing it from the working
> tree does not remove it from git history or from anyone's clone. Generating a
> new one and setting it in Script Properties makes the exposed value worthless,
> which is the fix that actually matters — purging history is optional cleanup
> afterwards.

The token is not real security on its own. A web app published to "Anyone" is
genuinely public; the token only stops casual scraping. The sheet's own sharing
settings are the real boundary.


## The one thing that governs the whole client design

**Apps Script cannot return HTTP status codes.** Every response is `200`,
including failures. An auth rejection arrives as:

```
HTTP 200
{"error":"unauthorised"}
```

So `src/lib/sheets.ts` inspects the **body**, never the status, and throws a typed
`UpstreamError`. The route layer maps that to a real status with a
machine-readable code:

| Condition | Our code | Our status |
|---|---|---|
| Body contains `error: unauthorised` | `UNAUTHORISED` | 401 |
| Body contains any other `error` | `UPSTREAM_UNAVAILABLE` | 503 |
| Plain-text body starting `ERROR:` | `UPSTREAM_UNAVAILABLE` | 503 |
| No response within 10 s | `UPSTREAM_TIMEOUT` | 503 |
| Non-JSON body (usually a Google sign-in page) | `UPSTREAM_MALFORMED` | 502 |
| Deployment returns non-200 | `UPSTREAM_UNAVAILABLE` | 503 |
| `APPS_SCRIPT_URL` / `TOKEN` unset | `NOT_CONFIGURED` | 503 |

A non-JSON HTML body almost always means the deployment's access is not set to
**Anyone with the link**. The error message says so explicitly rather than
reporting a parse failure.

**There are two error conventions, not one.** `route()` catches every thrown
exception and its default branch answers with `textOut('ERROR: ' + message)` —
plain text, not JSON. Verified live: `?action=calibration` currently returns
`ERROR: unknown action calibration`. Only the token check uses the JSON
`{"error":"unauthorised"}` form. `src/lib/sheets.ts` handles both, and surfaces
the plain-text message rather than reporting it as malformed JSON.

## Existing endpoints (consume, do not rebuild)

All against the `/exec` URL. All return `200`.

| Query | Returns |
|---|---|
| `?action=list&tab=esp&limit=&from=&to=&location=&token=` | `{tab, count, rows[]}` |
| `?action=list&tab=reference&…&token=` | Same shape, reference columns |
| `?action=locations&token=` | `{locations:[{location,count,firstSeen,lastSeen}]}` |
| `?action=appendref&loc=&sampletype=&…&token=` | `{ok:true}` |
| `?action=health&token=` | `{ok,espRows,refRows,lastWrite,serverTime}` |

**The firmware's write path takes no token and must keep working untouched.**
Verify it after any script change.

## Header-to-JSON key transform

The script derives JSON keys from sheet headers: lowercase, drop `(`, `)` and
`%`, collapse every non-alphanumeric run to `_`, trim leading and trailing `_`.

### ESP_Data

| Column | Header | JSON key |
|---|---|---|
| A | Timestamp | `timestamp` |
| B | Location | `location` |
| C | Moisture raw ADC | `moisture_raw_adc` |
| D | Moisture (%) | `moisture` |
| E | TDS raw ADC | `tds_raw_adc` |
| F | TDS (ppm) | `tds_ppm` |
| G | Rain raw ADC | `rain_raw_adc` |
| H | Rain wetness (%) | `rain_wetness` |
| I | Rain state | `rain_state` |
| J | Soil temp (C) | `soil_temp_c` |
| K | Air temp (C) | `air_temp_c` |
| L | RH (%) | `rh` |
| M | Light (lux) | `light_lux` |

Every row also carries `id`, the sheet row number as a string.

### Reference_Readings — VERIFIED against `apps-script/Code.gs`

Confirmed by applying the script's own `keyFor()` to `HEADERS_REF`.

| Column | Header | Derived key |
|---|---|---|
| C | Sample type | `sample_type` |
| D | Depth (cm) | `depth_cm` |
| E | PMS-714 moisture (%) | `pms_714_moisture` |
| F | PCD-431 EC (uS/cm) | `pcd_431_ec_us_cm` |
| G | PCD-431 TDS (ppm) | `pcd_431_tds_ppm` |
| H | PCD-431 temp (C) | `pcd_431_temp_c` |
| I | Salinity meter (ppt) | `salinity_meter_ppt` |
| J | Salinity meter temp (C) | `salinity_meter_temp_c` |
| K | Observer | `observer` |
| L | Notes | `notes` |

### `appendref` parameter names — these do NOT match the column names

The write parameters are the script's own, and two of them are surprising. Get
one wrong and the row is still written, silently, with a blank in that column —
`numOrBlank` turns an `undefined` into `''` without complaint.

| Our field | Script parameter |
|---|---|
| `location` | `loc` |
| `sample_type` | `sampletype` |
| `depth_cm` | `depth` |
| `pms_714_moisture` | **`pms714`** |
| `pcd_431_ec_us_cm` | `ec` |
| `pcd_431_tds_ppm` | `tds` |
| `pcd_431_temp_c` | **`ectemp`** |
| `salinity_meter_ppt` | `salinity` |
| `salinity_meter_temp_c` | `saltemp` |
| `observer` | `observer` |
| `notes` | `notes` |
| `timestamp` | `timestamp` |

### One upstream behaviour worth knowing

`listRows` applies `limit` **before** the `from` / `to` / `location` filters: it
takes the newest N rows and then filters within them. For a dashboard that is
the right behaviour, but a query reaching far back in time can return fewer rows
than actually exist once the sheet grows past the limit. Not a bug to fix here —
the script is a fixed external API — but the analysis views must not assume a
range query is exhaustive.

## The `action=calibration` branch — WRITTEN, AWAITING DEPLOY

`apps-script/Code.gs` in this repo already contains it. Until you paste that file
into the editor and **Deploy → Manage deployments → New version**, the app's
calibration routes answer `501 UPSTREAM_ACTION_MISSING` and the UI says "deploy
the script" rather than reporting a generic outage — the live deployment
currently returns `ERROR: unknown action calibration`, which is detected
explicitly.

Run `setupSheets` once after deploying to create the `Calibration_Runs` tab with
its header row. Its columns:

| Col | Header | Type |
|---|---|---|
| A | Created | datetime |
| B | Name | string |
| C | Metric | `moisture` / `tds` |
| D | Model | `linear` / `poly2` |
| E | Coefficients | JSON array, highest order first |
| F | n | int |
| G | R² | float |
| H | RMSE | float |
| I | Range covered | float, span of the reference values |
| J | Point ids | JSON array of the pairs used |
| K | Notes | string |

Two sub-actions, matching the existing style:

- `?action=calibration&sub=list&token=…` → `{count, rows[]}`
- `?action=calibration&sub=append&name=&metric=&model=&coefficients=&n=&r2=&rmse=&range=&pointids=&notes=&token=…` → `{ok:true}`

The client side is written against this contract in
`src/lib/providers/sheets-provider.ts`, and the JSON keys produced by the
script's own `keyFor()` over `HEADERS_CAL` were verified to match
`calibrationRunSchema` exactly: `created, name, metric, model, coefficients, n,
r2, rmse, range_covered, point_ids, notes`.

Rows are append-only. A saved fit records what was believed at a point in time,
so editing one in place would destroy the history the student needs in order to
say which constants produced which dataset.

## Redeploying — the step that is easy to miss

Saving the script does **not** update the live endpoint. You must:

**Deploy → Manage deployments → (edit the active deployment) → New version →
Deploy**

Keeping the same deployment means the `/exec` URL does not change, so the
firmware keeps working. After any redeploy, confirm the tokenless write path
still accepts a row from the node before walking away.
