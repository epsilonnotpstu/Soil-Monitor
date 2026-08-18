import { describe, expect, it } from 'vitest';
import {
  absoluteHumidityGM3,
  actualVapourPressureKPa,
  dewPointC,
  saturationVapourPressureKPa,
  soilAirDeltaC,
  vapourPressureDeficitKPa,
  VALID_TEMP_MAX_C,
  VALID_TEMP_MIN_C,
} from './atmospheric';

describe('saturation vapour pressure', () => {
  it('matches the published Tetens value at 20 C', () => {
    // FAO-56 table 2 gives 2.338 kPa at 20 °C.
    expect(saturationVapourPressureKPa(20)).toBeCloseTo(2.338, 3);
  });

  it('matches the published Tetens value at 30 C', () => {
    // FAO-56 table 2 gives 4.243 kPa at 30 °C.
    expect(saturationVapourPressureKPa(30)).toBeCloseTo(4.243, 3);
  });

  it('rises monotonically with temperature', () => {
    let previous = -Infinity;
    for (let t = -10; t <= 45; t += 5) {
      const es = saturationVapourPressureKPa(t);
      if (es === null) throw new Error('expected a value');
      expect(es).toBeGreaterThan(previous);
      previous = es;
    }
  });

  it('refuses temperatures outside the published validity window', () => {
    expect(saturationVapourPressureKPa(VALID_TEMP_MIN_C - 0.1)).toBeNull();
    expect(saturationVapourPressureKPa(VALID_TEMP_MAX_C + 0.1)).toBeNull();
    expect(saturationVapourPressureKPa(VALID_TEMP_MIN_C)).not.toBeNull();
    expect(saturationVapourPressureKPa(VALID_TEMP_MAX_C)).not.toBeNull();
  });
});

describe('actual vapour pressure and VPD', () => {
  it('splits saturation vapour pressure by relative humidity', () => {
    const es = saturationVapourPressureKPa(25);
    const ea = actualVapourPressureKPa(25, 60);
    const vpd = vapourPressureDeficitKPa(25, 60);
    if (es === null || ea === null || vpd === null) {
      throw new Error('expected values');
    }
    expect(ea).toBeCloseTo(es * 0.6, 10);
    expect(ea + vpd).toBeCloseTo(es, 10);
  });

  it('reports no deficit at saturation', () => {
    expect(vapourPressureDeficitKPa(28, 100)).toBeCloseTo(0, 10);
  });

  it('grows as air warms at constant humidity', () => {
    const cool = vapourPressureDeficitKPa(25, 70);
    const warm = vapourPressureDeficitKPa(35, 70);
    if (cool === null || warm === null) throw new Error('expected values');
    expect(warm).toBeGreaterThan(cool);
  });
});

describe('dew point', () => {
  it('matches the published value at 25 C and 60% RH', () => {
    expect(dewPointC(25, 60)).toBeCloseTo(16.7, 1);
  });

  it('equals air temperature at saturation', () => {
    expect(dewPointC(30, 100)).toBeCloseTo(30, 6);
  });

  it('never exceeds air temperature', () => {
    for (const t of [5, 15, 25, 35, 45]) {
      for (const rh of [10, 40, 70, 99, 100]) {
        const td = dewPointC(t, rh);
        if (td === null) throw new Error('expected a value');
        expect(td).toBeLessThanOrEqual(t + 1e-9);
      }
    }
  });

  it('falls as the air dries', () => {
    const humid = dewPointC(30, 90);
    const dry = dewPointC(30, 30);
    if (humid === null || dry === null) throw new Error('expected values');
    expect(dry).toBeLessThan(humid);
  });
});

describe('absolute humidity', () => {
  it('matches the published value at 25 C and 60% RH', () => {
    // Standard psychrometric tables give ~13.8 g/m³.
    expect(absoluteHumidityGM3(25, 60)).toBeCloseTo(13.8, 1);
  });

  it('is proportional to relative humidity at fixed temperature', () => {
    const half = absoluteHumidityGM3(25, 50);
    const full = absoluteHumidityGM3(25, 100);
    if (half === null || full === null) throw new Error('expected values');
    expect(full).toBeCloseTo(half * 2, 8);
  });
});

describe('soil against air', () => {
  it('subtracts, keeping the sign', () => {
    expect(soilAirDeltaC(26.5, 31.2)).toBeCloseTo(-4.7, 10);
    expect(soilAirDeltaC(27.0, 22.0)).toBeCloseTo(5, 10);
  });

  it('keeps a genuine zero rather than treating it as missing', () => {
    expect(soilAirDeltaC(28, 28)).toBe(0);
  });
});

describe('missing inputs', () => {
  it('never substitutes a value for a gap', () => {
    expect(saturationVapourPressureKPa(null)).toBeNull();
    expect(actualVapourPressureKPa(null, 60)).toBeNull();
    expect(actualVapourPressureKPa(25, null)).toBeNull();
    expect(vapourPressureDeficitKPa(null, null)).toBeNull();
    expect(dewPointC(null, 60)).toBeNull();
    expect(dewPointC(25, null)).toBeNull();
    expect(absoluteHumidityGM3(25, null)).toBeNull();
    expect(soilAirDeltaC(null, 25)).toBeNull();
    expect(soilAirDeltaC(25, null)).toBeNull();
  });

  it('rejects a humidity that cannot be real', () => {
    // 0% RH in coastal Bangladesh is a broken sensor, not dry air, and its dew
    // point is negative infinity. Above 100% is equally impossible.
    expect(dewPointC(25, 0)).toBeNull();
    expect(dewPointC(25, -5)).toBeNull();
    expect(dewPointC(25, 101)).toBeNull();
    expect(vapourPressureDeficitKPa(25, 0)).toBeNull();
  });

  it('rejects non-finite input rather than propagating NaN', () => {
    expect(dewPointC(Number.NaN, 60)).toBeNull();
    expect(soilAirDeltaC(Number.POSITIVE_INFINITY, 25)).toBeNull();
  });
});
