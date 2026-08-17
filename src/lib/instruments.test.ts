import { describe, expect, it } from 'vitest';
import {
  isBelowCalibratedSpan,
  PCD_431,
  PMS_714,
  PMS_714_MOISTURE_UNCERTAINTY,
  SALINITY_PEN,
  uncertaintyFor,
} from './instruments';

describe('PMS-714 moisture uncertainty', () => {
  it('is exactly ±3.0 percentage points', () => {
    // 5% of 50% full scale = 2.5, plus 5 digits x 0.1 = 0.5.
    expect(PMS_714_MOISTURE_UNCERTAINTY.plusMinus).toBeCloseTo(3.0, 10);
    expect(PMS_714_MOISTURE_UNCERTAINTY.unit).toBe('%');
  });

  it('is flat across the range, because it is a full-scale figure', () => {
    const low = uncertaintyFor(PMS_714, 5, '%');
    const high = uncertaintyFor(PMS_714, 45, '%');
    expect(low?.plusMinus).toBeCloseTo(3.0, 10);
    expect(high?.plusMinus).toBeCloseTo(3.0, 10);
  });

  it('claims no band beyond the instrument range', () => {
    expect(uncertaintyFor(PMS_714, 80, '%')).toBeNull();
  });
});

describe('PCD-431 range-dependent uncertainty', () => {
  it('uses the 2000 uS range for a low reading', () => {
    // 3% of 2000 = 60, plus 1 digit x 1 = 1.
    expect(uncertaintyFor(PCD_431, 1500, 'µS/cm')?.plusMinus).toBeCloseTo(
      61,
      10,
    );
  });

  it('uses the 20 mS range for a high reading', () => {
    // 3% of 20000 = 600, plus 1 digit x 10 = 10.
    expect(uncertaintyFor(PCD_431, 9000, 'µS/cm')?.plusMinus).toBeCloseTo(
      610,
      10,
    );
  });

  it('does not report a tighter band than the selected range allows', () => {
    const low = uncertaintyFor(PCD_431, 1999, 'µS/cm')?.plusMinus ?? 0;
    const high = uncertaintyFor(PCD_431, 2001, 'µS/cm')?.plusMinus ?? 0;
    expect(high).toBeGreaterThan(low);
  });

  it('handles TDS in ppm on its own ranges', () => {
    expect(uncertaintyFor(PCD_431, 500, 'ppm')?.plusMinus).toBeCloseTo(61, 10);
    expect(uncertaintyFor(PCD_431, 15000, 'ppm')?.plusMinus).toBeCloseTo(
      610,
      10,
    );
  });

  it('returns null for a unit it does not measure', () => {
    expect(uncertaintyFor(PCD_431, 20, 'ppt')).toBeNull();
  });
});

describe('salinity pen calibrated span', () => {
  it('flags a 1:5 extract reading as below the calibrated span', () => {
    // Typical 1:5 extract is 0-0.5 ppt; P1 is 7 ppt.
    expect(isBelowCalibratedSpan(SALINITY_PEN, 0.3, 'ppt')).toBe(true);
    expect(isBelowCalibratedSpan(SALINITY_PEN, 0.9, 'ppt')).toBe(true);
  });

  it('does not flag a reading inside the seawater span', () => {
    expect(isBelowCalibratedSpan(SALINITY_PEN, 7, 'ppt')).toBe(false);
    expect(isBelowCalibratedSpan(SALINITY_PEN, 35, 'ppt')).toBe(false);
  });

  it('claims no accuracy band, because none is published', () => {
    expect(uncertaintyFor(SALINITY_PEN, 0.3, 'ppt')).toBeNull();
  });
});
