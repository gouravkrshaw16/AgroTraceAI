import { jsPDF } from 'jspdf';

export function downloadExportCompliancePdf(batch: {
  batchCode: string;
  cropName: string;
  farmName: string;
  district: string;
  exportDestination: string;
  quantityKg: number;
  plantingDate: string;
  expectedHarvestDate: string;
  exportGate: {
    overallStatus: string;
    label: string;
    phiCompliant: boolean;
    mrlCompliant: boolean;
    labVerified: boolean;
    docsComplete: boolean;
    reasons: string[];
  };
  sprays: Array<{
    pesticideName: string;
    activeIngredient: string;
    applicationDate: string;
    phiDaysApplied: number | null;
    earliestHarvestDate: string | null;
  }>;
  labReports: Array<{
    reportCode: string;
    activeIngredient: string;
    detectedResidue: number;
    unit: string;
    mrlLimitAtTest: number | null;
    status: string;
    testedAt: string;
  }>;
}) {
  const doc = new jsPDF();
  let y = 20;

  doc.setFillColor(22, 101, 52);
  doc.rect(0, 0, 210, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.text('AgroTrace AI — Export Compliance Dossier', 14, 15);
  doc.setFontSize(10);
  doc.text('Odisha Horticultural Pesticide Audit & Residue Traceability System', 14, 22);

  y = 40;
  doc.setTextColor(30, 41, 59);
  doc.setFontSize(13);
  doc.text(`Batch Code: ${batch.batchCode}`, 14, y);
  y += 8;

  doc.setFontSize(10);
  doc.text(`Crop: ${batch.cropName}  |  Origin: ${batch.farmName}, ${batch.district}, Odisha`, 14, y);
  y += 6;
  doc.text(`Destination: ${batch.exportDestination}  |  Volume: ${batch.quantityKg} kg`, 14, y);
  y += 6;
  doc.text(`Planting Date: ${batch.plantingDate}  |  Expected Harvest: ${batch.expectedHarvestDate}`, 14, y);
  y += 10;

  doc.setFontSize(12);
  doc.text(
    `Smart Export Gate Status: ${batch.exportGate.overallStatus} (${batch.exportGate.label})`,
    14,
    y
  );
  y += 7;
  doc.setFontSize(10);
  doc.text(
    `PHI Compliant: ${batch.exportGate.phiCompliant ? 'Yes' : 'No'}   |   Lab Verified: ${
      batch.exportGate.labVerified ? 'Yes' : 'Pending/No'
    }   |   MRL Compliant: ${batch.exportGate.mrlCompliant ? 'Yes' : 'No'}`,
    14,
    y
  );
  y += 7;
  batch.exportGate.reasons.forEach((reason) => {
    const lines = doc.splitTextToSize(`- ${reason}`, 180);
    doc.text(lines, 14, y);
    y += lines.length * 5;
  });

  y += 6;
  doc.setFontSize(12);
  doc.text('Pesticide Application & PHI Audit History', 14, y);
  y += 7;
  doc.setFontSize(9.5);
  if (batch.sprays.length === 0) {
    doc.text('No pesticide applications recorded.', 14, y);
    y += 6;
  } else {
    batch.sprays.forEach((s) => {
      doc.text(
        `${s.applicationDate} — ${s.pesticideName} (${s.activeIngredient}) | PHI: ${
          s.phiDaysApplied ?? 'N/A'
        }d | Earliest Harvest: ${s.earliestHarvestDate ?? 'N/A'}`,
        14,
        y
      );
      y += 6;
    });
  }

  y += 6;
  doc.setFontSize(12);
  doc.text('Accredited Laboratory Residue Reports', 14, y);
  y += 7;
  doc.setFontSize(9.5);
  if (batch.labReports.length === 0) {
    doc.text('No laboratory residue reports linked yet.', 14, y);
    y += 6;
  } else {
    batch.labReports.forEach((l) => {
      doc.text(
        `${l.reportCode} (${l.testedAt}) — ${l.activeIngredient}: ${l.detectedResidue} ${l.unit} (Limit: ${
          l.mrlLimitAtTest ?? 'Data unavailable'
        }) -> ${l.status}`,
        14,
        y
      );
      y += 6;
    });
  }

  y += 10;
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Note: Sample demonstration dataset. Official export clearance requires signed NABL laboratory certification.',
    14,
    y
  );

  doc.save(`${batch.batchCode}-compliance-report.pdf`);
}

export function downloadLabReportPdf(report: {
  reportCode: string;
  batchCode: string;
  cropName: string;
  labName: string;
  activeIngredient: string;
  pesticideTested: string;
  detectedResidue: number;
  unit: string;
  mrlLimitAtTest: number | null;
  mrlUnit?: string | null;
  regulatorySource?: string | null;
  destination: string;
  status: string;
  testedAt: string;
  reportNotes: string | null;
}) {
  const doc = new jsPDF();
  doc.setFillColor(22, 101, 52);
  doc.rect(0, 0, 210, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text('AgroTrace AI — Laboratory Residue Certificate', 14, 15);
  doc.setFontSize(9.5);
  doc.text(`${report.labName} · Report ${report.reportCode}`, 14, 22);

  let y = 40;
  doc.setTextColor(30, 41, 59);
  doc.setFontSize(11);
  doc.text(`Batch ID: ${report.batchCode} (${report.cropName})`, 14, y);
  y += 8;
  doc.text(`Test Date: ${report.testedAt}   |   Target Market: ${report.destination}`, 14, y);
  y += 8;
  doc.text(`Pesticide / Active Ingredient: ${report.pesticideTested} (${report.activeIngredient})`, 14, y);
  y += 8;
  doc.text(
    `Detected Residue: ${report.detectedResidue} ${report.unit}   |   Applicable MRL: ${
      report.mrlLimitAtTest !== null ? `${report.mrlLimitAtTest} ${report.mrlUnit || 'mg/kg'}` : 'Data Unavailable'
    }`,
    14,
    y
  );
  if (report.regulatorySource) {
    y += 8;
    doc.text(`Regulatory Source: ${report.regulatorySource}`, 14, y);
  }
  y += 10;
  doc.setFontSize(13);
  doc.text(`Result Classification: ${report.status}`, 14, y);
  y += 10;
  doc.setFontSize(10);
  if (report.reportNotes) {
    const lines = doc.splitTextToSize(`Analyst Notes: ${report.reportNotes}`, 180);
    doc.text(lines, 14, y);
  }

  doc.save(`${report.reportCode}.pdf`);
}
