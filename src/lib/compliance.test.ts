import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculatePhiStatus,
  convertResidueConcentration,
  evaluateExportGateBatch,
  evaluateMrlResult,
  normalizeResidueUnit,
} from './compliance';

test('unit normalization and conversion across mg/kg, ppm, and ppb', () => {
  assert.equal(normalizeResidueUnit('mg/kg'), 'mg/kg');
  assert.equal(normalizeResidueUnit('ppm'), 'ppm');
  assert.equal(normalizeResidueUnit('ug/kg'), 'ppb');
  assert.equal(normalizeResidueUnit('ppb'), 'ppb');
  assert.equal(normalizeResidueUnit('ml/acre'), null);

  assert.equal(convertResidueConcentration(0.05, 'ppm', 'mg/kg'), 0.05);
  assert.equal(convertResidueConcentration(50, 'ppb', 'mg/kg'), 0.05);
  assert.equal(convertResidueConcentration(0.02, 'mg/kg', 'ppb'), 20);
  assert.equal(convertResidueConcentration(10, 'ml/acre', 'mg/kg'), null);
});

test('evaluateMrlResult returns GREEN when within MRL and RED when exceeding MRL', () => {
  const green = evaluateMrlResult(0.02, 0.05, { detectedUnit: 'mg/kg', mrlUnit: 'mg/kg' });
  assert.equal(green.status, 'GREEN');
  assert.equal(green.withinLimit, true);

  const exact = evaluateMrlResult(0.05, 0.05, { detectedUnit: 'ppm', mrlUnit: 'mg/kg' });
  assert.equal(exact.status, 'GREEN');
  assert.equal(exact.withinLimit, true);

  const red = evaluateMrlResult(0.08, 0.05, { detectedUnit: 'mg/kg', mrlUnit: 'mg/kg' });
  assert.equal(red.status, 'RED');
  assert.equal(red.withinLimit, false);
});

test('evaluateMrlResult converts ppb to mg/kg accurately', () => {
  const below = evaluateMrlResult(20, 0.05, { detectedUnit: 'ppb', mrlUnit: 'mg/kg' });
  assert.equal(below.status, 'GREEN');
  assert.equal(below.normalizedDetected, 0.02);

  const above = evaluateMrlResult(80, 0.05, { detectedUnit: 'ppb', mrlUnit: 'mg/kg' });
  assert.equal(above.status, 'RED');
  assert.equal(above.normalizedDetected, 0.08);
});

test('evaluateMrlResult handles missing regulatory values, pending lab results, incompatible units, and future effective dates', () => {
  const unavailable = evaluateMrlResult(0.02, null);
  assert.equal(unavailable.status, 'YELLOW');
  assert.equal(unavailable.withinLimit, null);
  assert.match(unavailable.reason, /Data Unavailable/i);

  const pendingLab = evaluateMrlResult(null, 1.0);
  assert.equal(pendingLab.status, 'YELLOW');
  assert.equal(pendingLab.withinLimit, null);

  const incompatible = evaluateMrlResult(5, 0.5, { detectedUnit: 'ml/acre', mrlUnit: 'mg/kg' });
  assert.equal(incompatible.status, 'YELLOW');
  assert.equal(incompatible.withinLimit, null);

  const futureStd = evaluateMrlResult(0.01, 0.05, {
    effectiveDate: '2027-06-01',
    referenceDate: '2026-11-30',
  });
  assert.equal(futureStd.status, 'YELLOW');
  assert.equal(futureStd.effectiveStatus, 'FUTURE_PENDING');
});

test('evaluateExportGateBatch never approves GREEN without verified PASS lab report', () => {
  const pending = evaluateExportGateBatch({
    hasSprayRecords: true,
    sprayRecords: [
      {
        pesticideName: 'Neemazal T/S 1% EC',
        activeIngredient: 'Azadirachtin',
        applicationDate: '2026-10-01',
        phiDaysApplied: 3,
      },
    ],
    labReports: [],
    exportDestination: 'European Union',
    hasMissingDocs: false,
    referenceDate: '2026-11-30',
  });
  assert.equal(pending.overallStatus, 'YELLOW');
  assert.equal(pending.labVerified, false);

  const unitConvertedPass = evaluateExportGateBatch({
    hasSprayRecords: true,
    sprayRecords: [
      {
        pesticideName: 'Ridomil Gold',
        activeIngredient: 'Metalaxyl-M',
        applicationDate: '2026-10-01',
        phiDaysApplied: 21,
      },
    ],
    labReports: [
      {
        activeIngredient: 'Metalaxyl-M',
        detectedResidue: 20,
        unit: 'ppb',
        mrlLimitAtTest: 0.05,
        mrlUnit: 'mg/kg',
        status: 'PASS',
        destination: 'European Union',
      },
    ],
    exportDestination: 'European Union',
    hasMissingDocs: false,
    referenceDate: '2026-11-30',
  });
  assert.equal(unitConvertedPass.overallStatus, 'GREEN');
});

test('calculatePhiStatus enforces label PHI without inventing values', () => {
  const missing = calculatePhiStatus('2026-11-01', null, '2026-11-30');
  assert.equal(missing.status, 'PHI_UNAVAILABLE');
  const eligible = calculatePhiStatus('2026-11-01', 14, '2026-11-30');
  assert.equal(eligible.status, 'ELIGIBLE');
});
