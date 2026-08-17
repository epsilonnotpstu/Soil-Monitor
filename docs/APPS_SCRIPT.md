# The Google Apps Script API

The script is **already deployed and the firmware depends on it**. It is treated
as a fixed external API and is not rewritten from this codebase. One branch is
added to it — `action=calibration` — and that is the only change.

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
| No response within 10 s | `UPSTREAM_TIMEOUT` | 503 |
| Non-JSON body (usually a Google sign-in page) | `UPSTREAM_MALFORMED` | 502 |
| Deployment returns non-200 | `UPSTREAM_UNAVAILABLE` | 503 |
| `APPS_SCRIPT_URL` / `TOKEN` unset | `NOT_CONFIGURED` | 503 |

A non-JSON HTML body almost always means the deployment's access is not set to
**Anyone with the link**. The error message says so explicitly rather than
reporting a parse failure.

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

### Reference_Readings — DERIVED, NOT YET VERIFIED

These keys are the transform applied by hand to the documented headers. They are
**reconciled against a real response before anything depends on them**.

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

> **Open item.** Call `?action=list&tab=reference&limit=1&token=…` once and
> compare. If a key differs, fix `referenceReadingSchema` in `src/lib/schemas.ts`
> — that is the only place it appears.

## The branch to add: `action=calibration`

Backed by a new tab `Calibration_Runs`, with these columns:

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

The client side is already written against this contract in
`src/lib/providers/sheets-provider.ts`. The script code lands in
`apps-script/Code.gs` in Phase 4.

## Redeploying — the step that is easy to miss

Saving the script does **not** update the live endpoint. You must:

**Deploy → Manage deployments → (edit the active deployment) → New version →
Deploy**

Keeping the same deployment means the `/exec` URL does not change, so the
firmware keeps working. After any redeploy, confirm the tokenless write path
still accepts a row from the node before walking away.
