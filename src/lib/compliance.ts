export type ComplianceColorStatus = 'GREEN' | 'YELLOW' | 'RED';

export interface PhiCalculationResult {
  applicationDate: string;
  phiDays: number | null;
  earliestHarvestDate: string | null;
  remainingDays: number | null;
  status: 'ELIGIBLE' | 'WAITING' | 'PHI_UNAVAILABLE';
}

export interface MrlEvaluationOptions {
  detectedUnit?: string | null;
  mrlUnit?: string | null;
  effectiveDate?: string | null;
  referenceDate?: string | null;
  regulatoryException?: string | null;
}

export interface MrlCheckResult {
  status: ComplianceColorStatus;
  reason: string;
  withinLimit: boolean | null;
  normalizedDetected?: number | null;
  normalizedUnit?: string | null;
  effectiveStatus?: 'ACTIVE' | 'FUTURE_PENDING';
  exceptionNotice?: string | null;
}

export interface ExportGateInput {
  hasSprayRecords: boolean;
  sprayRecords: Array<{
    pesticideName: string;
    activeIngredient: string;
    applicationDate: string;
    phiDaysApplied: number | null;
  }>;
  labReports: Array<{
    activeIngredient: string;
    detectedResidue: number;
    unit?: string;
    mrlLimitAtTest: number | null;
    mrlUnit?: string;
    status: string; // PASS | FAIL | PENDING
    destination: string;
  }>;
  exportDestination: string;
  hasMissingDocs: boolean;
  referenceDate?: string; // YYYY-MM-DD
}

export interface ExportGateEvaluation {
  overallStatus: ComplianceColorStatus;
  label: string;
  phiCompliant: boolean;
  mrlCompliant: boolean;
  labVerified: boolean;
  docsComplete: boolean;
  reasons: string[];
}

export type CanonicalResidueUnit = 'mg/kg' | 'ppm' | 'ppb';

export function normalizeResidueUnit(unit?: string | null): CanonicalResidueUnit | null {
  if (!unit) return 'mg/kg';
  const cleaned = unit.trim().toLowerCase();
  if (cleaned === 'mg/kg' || cleaned === 'mg kg-1') return 'mg/kg';
  if (cleaned === 'ppm') return 'ppm';
  if (cleaned === 'ppb' || cleaned === 'ug/kg' || cleaned === 'µg/kg' || cleaned === 'μg/kg') return 'ppb';
  return null;
}

export function convertResidueConcentration(
  value: number,
  fromUnit?: string | null,
  toUnit?: string | null
): number | null {
  if (!Number.isFinite(value) || value < 0) return null;
  const src = normalizeResidueUnit(fromUnit);
  const dst = normalizeResidueUnit(toUnit);
  if (!src || !dst) return null;

  // Convert source to mg/kg (1 ppm === 1 mg/kg, 1000 ppb === 1 mg/kg)
  const inMgKg = src === 'ppb' ? value / 1000 : value;
  const converted = dst === 'ppb' ? inMgKg * 1000 : inMgKg;
  return Number(converted.toFixed(6));
}

function parseIsoDate(dateStr: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (Number.isNaN(dt.getTime())) return null;
  return dt;
}

function formatIsoDate(dt: Date): string {
  return dt.toISOString().slice(0, 10);
}

/**
 * Computes PHI eligibility strictly from verified label PHI days.
 * Never invents PHI values if phiDays is null or negative.
 */
export function calculatePhiStatus(
  applicationDate: string,
  phiDays: number | null | undefined,
  referenceDate: string = new Date().toISOString().slice(0, 10)
): PhiCalculationResult {
  if (phiDays === null || phiDays === undefined || phiDays < 0 || !Number.isFinite(phiDays)) {
    return {
      applicationDate,
      phiDays: null,
      earliestHarvestDate: null,
      remainingDays: null,
      status: 'PHI_UNAVAILABLE',
    };
  }

  const appDt = parseIsoDate(applicationDate);
  const refDt = parseIsoDate(referenceDate);
  if (!appDt || !refDt) {
    return {
      applicationDate,
      phiDays: null,
      earliestHarvestDate: null,
      remainingDays: null,
      status: 'PHI_UNAVAILABLE',
    };
  }

  const earliestDt = new Date(appDt.getTime() + Math.round(phiDays) * 86400000);
  const earliestHarvestDate = formatIsoDate(earliestDt);
  const diffMs = earliestDt.getTime() - refDt.getTime();
  const remainingDays = Math.max(0, Math.ceil(diffMs / 86400000));

  return {
    applicationDate,
    phiDays: Math.round(phiDays),
    earliestHarvestDate,
    remainingDays,
    status: remainingDays === 0 ? 'ELIGIBLE' : 'WAITING',
  };
}

/**
 * Evaluates a laboratory residue concentration against an applicable MRL limit.
 * Handles unit conversions (mg/kg, ppm, ppb), effective dates, and regulatory exceptions.
 * Never guesses MRL values: null MRL returns YELLOW ("Data Unavailable").
 */
export function evaluateMrlResult(
  detectedResidue: number | null | undefined,
  mrlLimit: number | null | undefined,
  options: MrlEvaluationOptions = {}
): MrlCheckResult {
  const mUnit = options.mrlUnit?.trim() || 'mg/kg';
  const dUnit = options.detectedUnit?.trim() || mUnit;
  const exceptionNotice = options.regulatoryException?.trim() || null;

  if (mrlLimit === null || mrlLimit === undefined || !Number.isFinite(mrlLimit) || mrlLimit < 0) {
    return {
      status: 'YELLOW',
      withinLimit: null,
      normalizedDetected: null,
      normalizedUnit: mUnit,
      effectiveStatus: 'ACTIVE',
      exceptionNotice,
      reason: 'Data Unavailable: No verified regulatory MRL value exists for this crop, active ingredient, and destination.',
    };
  }

  if (options.effectiveDate && options.referenceDate) {
    const effDt = parseIsoDate(options.effectiveDate);
    const refDt = parseIsoDate(options.referenceDate);
    if (effDt && refDt && effDt.getTime() > refDt.getTime()) {
      return {
        status: 'YELLOW',
        withinLimit: null,
        normalizedDetected: null,
        normalizedUnit: mUnit,
        effectiveStatus: 'FUTURE_PENDING',
        exceptionNotice,
        reason: `Regulatory verification pending: standard effective date (${options.effectiveDate}) is not yet active as of ${options.referenceDate}.`,
      };
    }
  }

  if (detectedResidue === null || detectedResidue === undefined || !Number.isFinite(detectedResidue)) {
    return {
      status: 'YELLOW',
      withinLimit: null,
      normalizedDetected: null,
      normalizedUnit: mUnit,
      effectiveStatus: 'ACTIVE',
      exceptionNotice,
      reason: 'Laboratory residue testing is pending verification.',
    };
  }

  if (detectedResidue < 0) {
    return {
      status: 'YELLOW',
      withinLimit: null,
      normalizedDetected: null,
      normalizedUnit: mUnit,
      effectiveStatus: 'ACTIVE',
      exceptionNotice,
      reason: 'Measured residue concentration must be a non-negative number.',
    };
  }

  const normalizedDetected = convertResidueConcentration(detectedResidue, dUnit, mUnit);
  if (normalizedDetected === null) {
    return {
      status: 'YELLOW',
      withinLimit: null,
      normalizedDetected: null,
      normalizedUnit: mUnit,
      effectiveStatus: 'ACTIVE',
      exceptionNotice,
      reason: `Unable to compare units (${dUnit} vs ${mUnit}). Supported residue units: mg/kg, ppm, ppb (µg/kg).`,
    };
  }

  const convertedLabel =
    normalizeResidueUnit(dUnit) !== normalizeResidueUnit(mUnit)
      ? ` (= ${normalizedDetected} ${mUnit})`
      : '';

  if (normalizedDetected > mrlLimit) {
    return {
      status: 'RED',
      withinLimit: false,
      normalizedDetected,
      normalizedUnit: mUnit,
      effectiveStatus: 'ACTIVE',
      exceptionNotice,
      reason: `Measured residue (${detectedResidue} ${dUnit}${convertedLabel}) exceeds applicable MRL (${mrlLimit} ${mUnit}).`,
    };
  }

  return {
    status: 'GREEN',
    withinLimit: true,
    normalizedDetected,
    normalizedUnit: mUnit,
    effectiveStatus: 'ACTIVE',
    exceptionNotice,
    reason: `Laboratory-confirmed residue (${detectedResidue} ${dUnit}${convertedLabel}) is within applicable MRL (${mrlLimit} ${mUnit}).`,
  };
}

/**
 * Smart Export Gate Batch Evaluation Engine.
 * Hard Rule: Never classify a batch as GREEN (lab-verified) without an actual linked PASS lab report.
 */
export function evaluateExportGateBatch(input: ExportGateInput): ExportGateEvaluation {
  const refDate = input.referenceDate || new Date().toISOString().slice(0, 10);
  const reasons: string[] = [];

  // 1. PHI check across all spray applications
  let phiCompliant = true;
  if (input.hasSprayRecords && input.sprayRecords.length > 0) {
    for (const spray of input.sprayRecords) {
      const phi = calculatePhiStatus(spray.applicationDate, spray.phiDaysApplied, refDate);
      if (phi.status === 'PHI_UNAVAILABLE') {
        phiCompliant = false;
        reasons.push(`Verified PHI label duration missing for ${spray.pesticideName}.`);
      } else if (phi.status === 'WAITING') {
        phiCompliant = false;
        reasons.push(
          `PHI active for ${spray.pesticideName}: ${phi.remainingDays} day(s) remaining until ${phi.earliestHarvestDate}.`
        );
      }
    }
  }

  // 2. Laboratory Verification & MRL check
  const relevantReports = input.labReports.filter(
    (r) => !input.exportDestination || r.destination === input.exportDestination
  );
  const effectiveReports = relevantReports.length > 0 ? relevantReports : input.labReports;

  const hasFailReport = effectiveReports.some((r) => {
    if (r.status === 'FAIL') return true;
    const mrlCheck = evaluateMrlResult(r.detectedResidue, r.mrlLimitAtTest, {
      detectedUnit: r.unit,
      mrlUnit: r.mrlUnit || 'mg/kg',
    });
    return mrlCheck.status === 'RED';
  });

  const hasPassReport = effectiveReports.some((r) => {
    if (r.status !== 'PASS') return false;
    const mrlCheck = evaluateMrlResult(r.detectedResidue, r.mrlLimitAtTest, {
      detectedUnit: r.unit,
      mrlUnit: r.mrlUnit || 'mg/kg',
    });
    return mrlCheck.status === 'GREEN';
  });

  const labVerified = hasPassReport && !hasFailReport;
  const mrlCompliant = !hasFailReport && hasPassReport;

  if (hasFailReport) {
    reasons.push('Laboratory residue analysis exceeds destination MRL limit.');
  } else if (!hasPassReport) {
    reasons.push('Accredited laboratory residue report is pending or missing.');
  }

  const docsComplete = !input.hasMissingDocs;
  if (!docsComplete) {
    reasons.push('Required export phytosanitary or spray log documentation is incomplete.');
  }

  // Final status determination
  if (hasFailReport) {
    return {
      overallStatus: 'RED',
      label: 'Non-compliant',
      phiCompliant,
      mrlCompliant: false,
      labVerified: false,
      docsComplete,
      reasons,
    };
  }

  if (!phiCompliant && input.sprayRecords.some((s) => calculatePhiStatus(s.applicationDate, s.phiDaysApplied, refDate).status === 'WAITING')) {
    return {
      overallStatus: 'RED',
      label: 'Non-compliant (PHI Active)',
      phiCompliant: false,
      mrlCompliant,
      labVerified,
      docsComplete,
      reasons,
    };
  }

  if (phiCompliant && mrlCompliant && labVerified && docsComplete) {
    return {
      overallStatus: 'GREEN',
      label: 'Verified',
      phiCompliant: true,
      mrlCompliant: true,
      labVerified: true,
      docsComplete: true,
      reasons: ['All spray records, PHI intervals, laboratory MRL tests, and export documents are verified.'],
    };
  }

  return {
    overallStatus: 'YELLOW',
    label: 'Pending',
    phiCompliant,
    mrlCompliant,
    labVerified,
    docsComplete,
    reasons: reasons.length > 0 ? reasons : ['Verification pending laboratory report or documentation.'],
  };
}

/**
 * Masks private farmer details for public QR verification pages.
 */
export function maskFarmerIdentity(
  fullName: string,
  district: string,
  fpoName?: string | null
): { producerDisplay: string; regionDisplay: string } {
  const parts = fullName.trim().split(/\s+/);
  const maskedName =
    parts.length > 1
      ? `${parts[0][0]}*** ${parts[parts.length - 1][0]}***`
      : `${parts[0]?.[0] || 'F'}***`;

  return {
    producerDisplay: fpoName ? `${maskedName} (${fpoName})` : `${maskedName} (Verified Grower)`,
    regionDisplay: `${district}, Odisha`,
  };
}
