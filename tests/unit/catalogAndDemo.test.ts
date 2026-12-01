import { describe, expect, it } from 'vitest';
import {
  MP_55_DISTRICTS as SERVER_DISTRICTS,
  MP_DEPARTMENTS as SERVER_DEPTS,
  deterministicClassifyGrievance,
  isValidMpDistrict,
} from '../../server/mpCatalog.ts';
import {
  MP_55_DISTRICTS as CLIENT_DISTRICTS,
  MP_DEPARTMENTS as CLIENT_DEPTS,
  MP_DIVISIONS,
  PILOT_DISTRICT_BLOCKS,
  PILOT_DISTRICT_NAMES,
  projectMpCoord,
} from '../../src/data/mpDistricts.ts';
import { runDemoGrievanceAnalysis } from '../../src/lib/demoSimulation.ts';

describe('Madhya Pradesh 55-District & 14-Department Catalog', () => {
  it('contains exactly 55 verified districts across server and client catalogs', () => {
    expect(SERVER_DISTRICTS).toHaveLength(55);
    expect(CLIENT_DISTRICTS).toHaveLength(55);

    const serverNames = new Set(SERVER_DISTRICTS.map((d) => d.nameEn));
    const clientNames = new Set(CLIENT_DISTRICTS.map((d) => d.nameEn));
    expect(serverNames.size).toBe(55);
    expect(clientNames.size).toBe(55);

    for (const name of serverNames) {
      expect(clientNames.has(name)).toBe(true);
    }
  });

  it('verifies newly created districts Maihar, Mauganj, and Pandhurna are indexed', () => {
    const newDistricts = ['Maihar', 'Mauganj', 'Pandhurna'];
    for (const d of newDistricts) {
      expect(isValidMpDistrict(d)).toBe(true);
      const clientRecord = CLIENT_DISTRICTS.find((rec) => rec.nameEn === d);
      expect(clientRecord).toBeDefined();
      expect(clientRecord?.isNewDistrict).toBe(true);
    }
  });

  it('covers all 10 administrative divisions of Madhya Pradesh', () => {
    const activeDivisions = new Set(CLIENT_DISTRICTS.map((d) => d.division));
    expect(activeDivisions.size).toBe(10);
    const expected = [
      'Bhopal',
      'Chambal',
      'Gwalior',
      'Indore',
      'Jabalpur',
      'Narmadapuram',
      'Rewa',
      'Sagar',
      'Shahdol',
      'Ujjain',
    ];
    for (const div of expected) {
      expect(activeDivisions.has(div)).toBe(true);
    }
  });

  it('validates 14 public service departments and categories', () => {
    expect(SERVER_DEPTS).toHaveLength(14);
    expect(CLIENT_DEPTS).toHaveLength(14);
    const serverDeptNames = Array.from(SERVER_DEPTS);
    const clientDeptNames = CLIENT_DEPTS.map((d) => d.name);
    expect(serverDeptNames).toEqual(clientDeptNames);

    for (const dept of CLIENT_DEPTS) {
      expect(dept.categories.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('projects geographic coordinates inside SVG canvas view boundaries', () => {
    for (const d of CLIENT_DISTRICTS) {
      const { x, y } = projectMpCoord(d.lat, d.lng);
      expect(x).toBeGreaterThanOrEqual(20);
      expect(x).toBeLessThanOrEqual(800);
      expect(y).toBeGreaterThanOrEqual(20);
      expect(y).toBeLessThanOrEqual(540);
    }
  });

  it('provides blocks for all 4 pilot districts', () => {
    for (const name of PILOT_DISTRICT_NAMES) {
      const blocks = PILOT_DISTRICT_BLOCKS[name];
      expect(blocks).toBeDefined();
      expect(blocks.length).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('Bilingual Triage & Deterministic Classification', () => {
  it('classifies handpump cylinder issues to Water Supply in Hindi', () => {
    const text = 'ग्राम पंचायत में इंडिया मार्क II हैंडपंप 10 दिन से बंद पड़ा है और वॉशर खराब है।';
    const res = deterministicClassifyGrievance(text, 'Water Supply');
    expect(res.department).toBe('Water Supply');
    expect(res.urgency).toBe('high');
    expect(res.category).toBe('Handpump Cylinder Failure');
  });

  it('classifies transformer spark & low voltage to Electricity', () => {
    const text = 'Distribution transformer sparking with low voltage across 30 houses.';
    const res = deterministicClassifyGrievance(text, 'Electricity');
    expect(res.department).toBe('Electricity');
    expect(res.urgency).toBe('critical');
    expect(res.category).toBe('Transformer Voltage Drop');
  });

  it('classifies pothole & road damage to Roads and Infrastructure', () => {
    const text = 'मुख्य सड़क पर गहरे गड्ढे हैं जिससे दुर्घटना का खतरा है।';
    const res = deterministicClassifyGrievance(text, 'Roads and Infrastructure');
    expect(res.department).toBe('Roads and Infrastructure');
    expect(res.category).toBe('Road & Culvert Repair');
  });

  it('runs client-side demo simulation with PII masking and bilingual summaries', () => {
    const sim = runDemoGrievanceAnalysis({
      rawText: 'मेरा नाम सुरेश है, संपर्क 9826011223, नल जल की लाइन Basoda में फूट गई है।',
      district: 'Vidisha',
      block: 'Basoda',
      reopenCount: 1,
    });
    expect(sim.redactedText).toContain('[REDACTED_NAME]');
    expect(sim.redactedText).toContain('[REDACTED_PHONE]');
    expect(sim.piiRedactedCount).toBeGreaterThanOrEqual(2);
    expect(sim.analysis.matchedClusterId).toBe('RC-PHE-002');
    expect(sim.analysis.bilingualSummaryEn).toBeTruthy();
    expect(sim.analysis.bilingualSummaryHi).toBeTruthy();
    expect(sim.guardrailPassed).toBe(true);
  });
});

import { findNearestMpDistrict, haversineDistanceKm } from '../../src/lib/geoTools.ts';

describe('Geospatial Haversine & Nearest MP District Matcher', () => {
  it('resolves Bhopal and Indore coordinates to their exact MP districts', () => {
    const bhopalMatch = findNearestMpDistrict(23.2599, 77.4126);
    expect(bhopalMatch.district.nameEn).toBe('Bhopal');
    expect(bhopalMatch.distanceKm).toBeLessThan(5);

    const indoreMatch = findNearestMpDistrict(22.7196, 75.8577);
    expect(indoreMatch.district.nameEn).toBe('Indore');
    expect(indoreMatch.distanceKm).toBeLessThan(5);
  });

  it('computes accurate Haversine distance between Bhopal and Sehore (~35-45 km)', () => {
    const dist = haversineDistanceKm(23.2599, 77.4126, 23.2032, 77.0844);
    expect(dist).toBeGreaterThan(25);
    expect(dist).toBeLessThan(55);
  });
});
