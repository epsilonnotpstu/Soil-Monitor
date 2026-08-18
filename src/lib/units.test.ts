import { describe, expect, it } from 'vitest';
import {
  classifyIrrigationWater,
  classifySalinity,
  ecToPpt,
  ecToTds,
  extract15ToEce,
  microSiemensToDeciSiemens,
  osmoticPotentialMPa,
  percentToPpt,
  ppmToPpt,
  pptToPercent,
  pptToPpm,
  SOIL_TEXTURES,
  tdsToEc,
} from './units';

describe('conductivity conversions', () => {
  it('treats 1 dS/m as 1000 uS/cm', () => {
    expect(microSiemensToDeciSiemens(1000)).toBe(1);
    expect(microSiemensToDeciSiemens(2500)).toBe(2.5);
  });

  it('round-trips without drift at field magnitudes', () => {
    for (const uScm of [0, 1, 250, 1999, 20000]) {
      expect(microSiemensToDeciSiemens(uScm) * 1000).toBeCloseTo(uScm, 10);
    }
  });
});

describe('TDS conversions', () => {
  it('applies the NaCl scale of 0.5', () => {
    expect(ecToTds(1000, 'nacl')).toBe(500);
  });

  it('applies the 442 scale of 0.7', () => {
    expect(ecToTds(1000, '442')).toBe(700);
  });

  it('inverts cleanly', () => {
    expect(tdsToEc(ecToTds(1234, 'nacl'), 'nacl')).toBeCloseTo(1234, 10);
    expect(tdsToEc(ecToTds(1234, '442'), '442')).toBeCloseTo(1234, 10);
  });

  it('keeps a zero reading at zero rather than treating it as absent', () => {
    // A TDS probe in air reads 0. That is a real measurement, not a gap.
    expect(ecToTds(0, 'nacl')).toBe(0);
  });

  it('carries the scale through to ppt, like every other TDS figure', () => {
    // 1000 µS/cm is 0.5 ppt on the NaCl scale and 0.7 ppt on the 442 scale.
    // Getting this wrong is the same 40% error as getting TDS wrong.
    expect(ecToPpt(1000, 'nacl')).toBeCloseTo(0.5, 10);
    expect(ecToPpt(1000, '442')).toBeCloseTo(0.7, 10);
    expect(ecToPpt(0, 'nacl')).toBe(0);
  });
});

describe('salinity mass fractions', () => {
  it('treats 1 ppt as 1000 ppm', () => {
    expect(pptToPpm(1)).toBe(1000);
    expect(ppmToPpt(1000)).toBe(1);
    expect(ppmToPpt(350)).toBe(0.35);
  });

  it('treats 1 percent as 10 ppt', () => {
    expect(percentToPpt(1)).toBe(10);
    expect(percentToPpt(3.5)).toBe(35);
    expect(pptToPercent(35)).toBe(3.5);
  });
});

describe('1:5 extract to ECe', () => {
  it('uses the documented midpoint per texture', () => {
    expect(extract15ToEce(1, 'sandy')).toBe(12);
    expect(extract15ToEce(1, 'loam')).toBe(8);
    expect(extract15ToEce(1, 'clay')).toBe(5.5);
  });

  it('keeps every midpoint inside its published range', () => {
    for (const t of Object.values(SOIL_TEXTURES)) {
      expect(t.factor).toBeGreaterThanOrEqual(t.min);
      expect(t.factor).toBeLessThanOrEqual(t.max);
    }
  });

  it('honours an explicit factor override', () => {
    expect(extract15ToEce(1, 'loam', 7)).toBe(7);
  });
});

describe('salinity classification', () => {
  it('classifies a saturation extract directly', () => {
    expect(classifySalinity(1.5, { sample: 'saturation_extract' })).toEqual({
      status: 'classified',
      eceDSm: 1.5,
      class: 'non_saline',
      conversion: null,
    });
  });

  it('places each boundary in the upper class', () => {
    const basis = { sample: 'saturation_extract' } as const;
    const at = (v: number) => {
      const r = classifySalinity(v, basis);
      if (r.status !== 'classified') throw new Error('expected a class');
      return r.class;
    };
    expect(at(1.99)).toBe('non_saline');
    expect(at(2)).toBe('slightly_saline');
    expect(at(3.99)).toBe('slightly_saline');
    expect(at(4)).toBe('moderately_saline');
    expect(at(7.99)).toBe('moderately_saline');
    expect(at(8)).toBe('strongly_saline');
    expect(at(15.99)).toBe('strongly_saline');
    expect(at(16)).toBe('very_strongly_saline');
    expect(at(40)).toBe('very_strongly_saline');
  });

  it('converts a 1:5 extract before classifying, and reports the conversion', () => {
    // 0.4 dS/m in a 1:5 extract is NOT non-saline soil. On a loam it is ~3.2
    // dS/m ECe, which is slightly saline. Classifying the raw 0.4 would have
    // called it non-saline and been wrong by a whole class.
    const result = classifySalinity(0.4, {
      sample: 'extract_1_5',
      texture: 'loam',
    });
    expect(result).toEqual({
      status: 'classified',
      eceDSm: 3.2,
      class: 'slightly_saline',
      conversion: { texture: 'loam', factor: 8, measuredDSm: 0.4 },
    });
  });

  it('refuses to classify a 1:5 extract when texture is unknown', () => {
    const result = classifySalinity(0.4, {
      sample: 'extract_1_5',
      texture: null,
    });
    expect(result.status).toBe('relative_only');
    expect(result).not.toHaveProperty('class');
  });

  it('returns no soil class for a water sample', () => {
    const result = classifySalinity(1.2, { sample: 'water' });
    expect(result.status).toBe('not_applicable');
    expect(result).not.toHaveProperty('class');
  });

  it('never applies ECe thresholds to a raw 1:5 reading', () => {
    // Same measured value, different bases, must not agree.
    const raw = classifySalinity(0.5, { sample: 'saturation_extract' });
    const extract = classifySalinity(0.5, {
      sample: 'extract_1_5',
      texture: 'sandy',
    });
    if (raw.status !== 'classified' || extract.status !== 'classified') {
      throw new Error('expected both to classify');
    }
    expect(raw.class).toBe('non_saline');
    expect(extract.eceDSm).toBe(6);
    expect(extract.class).toBe('moderately_saline');
  });
});

describe('osmotic potential', () => {
  it('matches the Handbook 60 relation', () => {
    // 0.36 atm per dS/m, and 1 atm = 0.101325 MPa, so ~ -0.036 MPa per dS/m.
    expect(osmoticPotentialMPa(1)).toBeCloseTo(-0.0365, 4);
    expect(osmoticPotentialMPa(4)).toBeCloseTo(-0.1459, 4);
  });

  it('is never positive — dissolved salt lowers water potential', () => {
    for (const ece of [0, 0.5, 2, 8, 16, 40]) {
      expect(osmoticPotentialMPa(ece)).toBeLessThanOrEqual(0);
    }
  });

  it('keeps salt-free water at zero rather than treating it as missing', () => {
    expect(osmoticPotentialMPa(0)).toBe(-0);
  });
});

describe('irrigation water quality', () => {
  it('applies the FAO-29 restriction bands', () => {
    expect(classifyIrrigationWater(500).restriction).toBe('none');
    expect(classifyIrrigationWater(700).restriction).toBe('slight_to_moderate');
    expect(classifyIrrigationWater(3000).restriction).toBe(
      'slight_to_moderate',
    );
    expect(classifyIrrigationWater(3001).restriction).toBe('severe');
  });

  it('applies the USSL C1-C4 hazard classes', () => {
    expect(classifyIrrigationWater(249).hazard).toBe('c1');
    expect(classifyIrrigationWater(250).hazard).toBe('c2');
    expect(classifyIrrigationWater(749).hazard).toBe('c2');
    expect(classifyIrrigationWater(750).hazard).toBe('c3');
    expect(classifyIrrigationWater(2249).hazard).toBe('c3');
    expect(classifyIrrigationWater(2250).hazard).toBe('c4');
  });

  it('reports both schemes, because neither subsumes the other', () => {
    const result = classifyIrrigationWater(1500);
    expect(result.restriction).toBe('slight_to_moderate');
    expect(result.hazard).toBe('c3');
    expect(result.ecDSm).toBeCloseTo(1.5, 10);
  });

  it('never reports a sodium hazard, which nothing here measures', () => {
    // The S1-S4 half of the USSL diagram needs individual cations. EC gives
    // total ionic strength and can never yield SAR.
    expect(classifyIrrigationWater(1500)).not.toHaveProperty('sodium');
    expect(classifyIrrigationWater(1500)).not.toHaveProperty('sar');
  });
});
