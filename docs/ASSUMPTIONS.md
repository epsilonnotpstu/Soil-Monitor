# Assumptions, constants and thresholds

Every hardcoded number in Mrittika is listed here with its basis. Nothing is
buried in a comment, because these numbers end up in a thesis and each one has to
survive a question from an examiner.

Three kinds of entry appear below:

- **Definitional** — a unit relationship that is true by definition. No citation
  needed beyond the SI or the unit's own definition.
- **Manufacturer** — taken from an instrument's published specification.
- **Judgement** — chosen by the developer. These are the ones to argue about, and
  each states why it was chosen and what changes if it is wrong.

---

## 1. Unit conversions — definitional

Implemented in `src/lib/units.ts`, tested in `src/lib/units.test.ts`.

| Relationship | Value | Kind |
|---|---|---|
| dS/m to mS/cm | 1 : 1 | Definitional |
| dS/m to µS/cm | 1 : 1000 | Definitional |
| ppt to ppm | 1 : 1000 | Definitional |
| salinity % to ppt | × 10 | Definitional |

## 2. TDS conversion scales — manufacturer / convention

TDS is **not measured**. A conductivity meter measures EC and multiplies by a
factor that depends on which salt mixture it assumes.

| Scale | k | Basis |
|---|---|---|
| NaCl | 0.5 | Sodium chloride reference solution |
| 442 | 0.7 | 40% sulfate, 40% bicarbonate, 20% chloride reference |

`TDS (ppm) = EC (µS/cm) × k`

The scale is never assumed by the app — it is carried explicitly through every
call. **Confirm which scale the PCD-431 is configured for before using any TDS
figure in the thesis**; the two differ by 40%.

## 3. Instrument accuracy — manufacturer

Implemented in `src/lib/instruments.ts`, tested in `src/lib/instruments.test.ts`.

### Lutron PMS-714 — soil moisture

- Range 0–50%, resolution 0.1%, accuracy ±(5% F.S. + 5 d)
- Full scale is 50%, so: 0.05 × 50 = 2.5, plus 5 × 0.1 = 0.5
- **Uncertainty = ±3.0 percentage points, flat across the range**

This is the ceiling on the entire moisture comparison. The app never presents the
node as more accurate than ±3.0 pp, because the reference it is measured against
is not. The band is shaded on every moisture comparison chart.

### Lutron PCD-431 — EC / TDS / temperature

Accuracy ±(3% F.S. + 1 d), so the band depends on the auto-selected range:

| Range | Full scale | Resolution | Uncertainty |
|---|---|---|---|
| EC low | 2,000 µS/cm | 1 µS/cm | ±61 µS/cm |
| EC high | 20,000 µS/cm | 10 µS/cm | ±610 µS/cm |
| TDS low | 2,000 ppm | 1 ppm | ±61 ppm |
| TDS high | 20,000 ppm | 10 ppm | ±610 ppm |

Temperature is 0–60 °C with ATC. **No accuracy figure is claimed for
temperature** — it was not supplied, and an invented band is worse than a missing
one because it looks authoritative.

Liquid only. The probe reads nothing meaningful in air.

### Pen-type salinity meter

- Two-point calibration at **P1 = 7 ppt** and **P2 = 40 ppt** — a seawater span
- A 1:5 soil extract typically falls between 0 and 0.5 ppt, an order of magnitude
  below P1, where the meter is extrapolating outside anything it was adjusted
  against
- **No accuracy figure is published for this unit, so none is claimed**

Behaviour: a reading below 1.0 ppt is recorded and displayed with an inline note
that it is below the calibrated range and that PCD-431 EC is the figure to trust.
It is excluded from salinity regressions by default, with a visible toggle to
include it. It is never blocked.

## 4. Salinity classification — published bands

Classes by EC of a **saturation extract** (ECe), in dS/m:

| ECe (dS/m) | Class |
|---|---|
| < 2 | Non-saline |
| 2–4 | Slightly saline |
| 4–8 | Moderately saline |
| 8–16 | Strongly saline |
| > 16 | Very strongly saline |

Boundaries are inclusive at the lower edge: exactly 2.0 dS/m is *slightly saline*.

**These bands are defined for ECe only.** They do not apply to a 1:5 extract, and
they do not apply to irrigation, pond or groundwater — water is judged on
irrigation-suitability scales instead, so `classifySalinity` returns
`not_applicable` for a water sample rather than a soil class.

## 5. The 1:5 extract factor — judgement, with published ranges

A 1:5 soil-to-water extract is diluted and reads roughly 5–14× **lower** than
ECe. The factor depends on texture, because texture governs how much water a
saturated paste holds.

| Texture | Published range | Default used | Kind |
|---|---|---|---|
| Sandy | 10–14 | 12 | Judgement (midpoint) |
| Loam | 7–9 | 8 | Judgement (midpoint) |
| Clay | 5–6 | 5.5 | Judgement (midpoint) |

The midpoint is a convenience, not a measurement. The UI shows the range next to
the selector and the factor is user-overridable, so the choice stays visible.

**The single most dangerous mistake this app could make** is applying ECe
thresholds directly to a 1:5 reading — it would understate salinity by close to
an order of magnitude and misclassify every plot in the study. This is prevented
structurally rather than by discipline: `classifySalinity` cannot be called
without stating the sample basis, and a 1:5 reading with no texture returns
`relative_only` (a ranking, no class) instead of a class.

Worked example from the test suite: 0.4 dS/m in a 1:5 extract on loam is ~3.2
dS/m ECe — *slightly saline*. Classifying the raw 0.4 would have called it
*non-saline*, wrong by a whole class.

## 6. Timekeeping — judgement

| Constant | Value | Basis |
|---|---|---|
| Field timezone | Asia/Dhaka, UTC+06:00, no DST | The site is in Bangladesh |

A timestamp arriving without a zone designator is treated as **field local time**,
not server local time. Otherwise the same sheet would produce different instants
on Vercel and on a laptop. All timestamps are stored and compared as ISO 8601 UTC
and displayed in Dhaka time in both locales, because every reading describes
something that happened at the site and the observer's notes say Dhaka time.

A **bare number is never interpreted as a timestamp**. It could be a spreadsheet
serial date, epoch seconds or epoch milliseconds, and guessing between them would
place readings anywhere from 1970 to 2093.

## 7. Freshness and gaps — judgement

Implemented in `src/lib/freshness.ts`.

| Constant | Value | Reasoning |
|---|---|---|
| `STALE_AFTER_SECONDS` | 300 (5 min) | The node writes every 30 s, so this is ten consecutive missed writes — well past noise, short enough to notice during a lab session. |
| `CHART_GAP_SECONDS` | 300 (5 min) | Beyond this a series is split rather than connected. A straight line across a six-hour hole asserts measurements that were never taken. |

Both are **judgement calls, not measurements**, and both are exposed as settings.

The node only runs when it is powered and joined to a phone hotspot, so gaps of
hours or days are **expected and normal**, not faults. Staleness is a state, not
an error.

## 8. Known-good sensor behaviour — never flagged as a fault

| Observation | Why it is correct |
|---|---|
| TDS reads 0 for long runs | The probe is in air. TDS is only meaningful in liquid, which happens during lab sessions, not continuously. |
| Rain wetness sits near 0% | The board is dry. This is the normal state. |
| `light_lux` is entirely empty | The BH1750 is not working. The card renders disabled reading "no data from this sensor" and the series is omitted from charts — never drawn as a flat line at zero, which would assert a measurement of darkness. |
| Multi-hour or multi-day gaps | The node was unpowered. |

The outlier review and the data-quality panel read `expectedZeroNote` from the
metric registry so they do not flag correct instrument behaviour as a problem.

## 9. Pairing and statistics — judgement

| Constant | Value | Reasoning |
|---|---|---|
| Pairing warning threshold | 600 s (10 min) | Beyond this a node reading and a reference reading may not describe the same soil state. Soil moisture changes fast, and a stale pair quietly poisons the regression. |
| Minimum points to fit | 8 | Below this a fit is not defensible. The app refuses rather than printing a flattering number. |
| Narrow-range warning | < 15 pp of moisture span | A regression built over a narrow wet range shows a high R² and predicts nothing outside it. |
| Outlier bound | 3 SD from a rolling median | Conventional. Points are flagged and listed, never auto-deleted — the student decides what is an outlier. |
| Outlier window | 11 readings | Counted in readings, not time, because the node samples irregularly. A point either side of a multi-hour gap is compared against readings that may be hours away. |
| Outlier scale | MAD × 1.4826 over the whole window | MAD rather than SD, because an SD is inflated by the outliers being looked for. Mean absolute deviation × 1.2533 substitutes when MAD collapses to zero, which quantised data causes constantly. |
| Limits of agreement | mean bias ± 1.96 SD | Standard Bland–Altman construction. |

## 9a. Outlier noise floors — judgement, per metric

A robust z-score alone is not enough on this hardware. The ADC quantises, so a
flat run of readings has almost no spread and an ordinary one-step wobble scores
as many sigma. Verified on real P-01 data: moisture steps between 38.0 and 39.1
with nothing wrong, and the review filled with those steps at 4σ before this
floor existed.

A point must therefore depart from its rolling median by more than the floor
below **in absolute terms**, as well as exceeding the sigma threshold.

| Metric | Floor | Basis |
|---|---|---|
| Soil moisture | 3.0 % | **Instrument-derived.** The PMS-714's own accuracy is ±3.0 pp, so a smaller excursion cannot be distinguished from measurement noise by anything in this study. |
| Soil temperature | 1.0 °C | Judgement. Buried soil does not step by a whole degree between readings 30 s apart. |
| Air temperature | 1.5 °C | Judgement. Air is more volatile than soil, but not by degrees per half-minute. |
| Relative humidity | 5 % | Judgement. RH sensors are noisy at this price point. |
| TDS | 100 ppm | Judgement. TDS only means anything in liquid, and entering liquid moves it by hundreds of ppm. |
| Surface wetness | 15 % | Judgement. The board reads near 0 or clearly wet; small moves are drift. |
| Light | 500 lux | **Untested placeholder.** The BH1750 has never reported, so this has never been exercised. |

Only the moisture floor is instrument-derived. The rest are stated judgements
and should be revisited once there is more than a few hours of data.

## 10. Missing versus zero — a rule, not a threshold

Implemented in `src/lib/normalise.ts`, tested in `src/lib/normalise.test.ts`.

A blank cell becomes `null` and renders as an em dash in a muted state. A zero
stays `0`, because it is a real measurement. Nothing interpolates, substitutes a
default, or carries the previous value forward.

Conflating the two would corrupt every statistic computed downstream, and it is
the failure this codebase is most carefully built to prevent — the type of every
reading field is `number | null`, and `noUncheckedIndexedAccess` makes the
compiler enforce the distinction rather than trusting discipline.

---

## Open items to confirm

- [ ] Which TDS scale (0.5 or 0.7) the PCD-431 is configured for
- [ ] Soil texture at each sampling point, so the 1:5 factor is chosen rather
      than defaulted
- [ ] Whether the reference JSON keys derived from the documented header
      transform match the deployed script's actual output (see
      `docs/APPS_SCRIPT.md`)
- [ ] Manufacturer accuracy for PCD-431 temperature, if it can be found
