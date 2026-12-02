import bcrypt from 'bcryptjs';
import { and, count, eq, isNull } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import {
  agriculturalBatches,
  auditLogs,
  complianceAssessments,
  crops,
  farmerProfiles,
  farmPlots,
  farms,
  laboratories,
  laboratoryReports,
  mrlStandards,
  notifications,
  pesticideApplications,
  pesticideLabels,
  pesticides,
  traceabilityRecords,
  users,
} from '../../../src/db/schema.ts';

let seedPromise: Promise<void> | null = null;
let seededDone = false;

async function syncMrlMetadataDefaults() {
  const rows = await db.select().from(mrlStandards);
  for (const row of rows) {
    if (row.regulatoryException) continue;
    let exceptionText: string | null = null;
    if (row.mrlLimit === null) {
      exceptionText = 'No established MRL in destination registry; verify importing country default tolerance.';
    } else if (row.activeIngredient === 'Carbendazim' && row.destination === 'European Union') {
      exceptionText = 'Strict EU Reg (EC) 396/2005 LOQ ceiling; disallowed for EU-certified organic spice consignments.';
    } else if (row.activeIngredient === 'Imidacloprid' && row.destination === 'European Union') {
      exceptionText = 'EU outdoor use restriction applies under Reg (EU) 2022/1324; default LOQ 0.01 mg/kg enforced.';
    } else if (row.activeIngredient === 'Azadirachtin' && row.destination === 'United States') {
      exceptionText = 'EPA 40 CFR 180.1161 botanical exemption threshold; confirm dried spice dehydration basis.';
    }
    if (exceptionText) {
      await db
        .update(mrlStandards)
        .set({ regulatoryException: exceptionText })
        .where(and(eq(mrlStandards.id, row.id), isNull(mrlStandards.regulatoryException)));
    }
  }

  const [{ value: mrlAuditCount }] = await db
    .select({ value: count() })
    .from(auditLogs)
    .where(eq(auditLogs.entityType, 'MRLStandard'));

  if (mrlAuditCount === 0 && rows.length > 0) {
    await db.insert(auditLogs).values({
      userId: null,
      userEmail: 'admin@agrotrace.in',
      action: 'MRL_DATASET_BASELINE_VERIFIED',
      entityType: 'MRLStandard',
      entityId: `1-${rows.length}`,
      details: `Verified ${rows.length} MRL baseline records across European Union, United States, and Codex Alimentarius.`,
    });
  }
}

export async function ensureSeedData(): Promise<void> {
  if (seededDone) return;
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    try {
      const [{ value: userCount }] = await db.select({ value: count() }).from(users);
      if (userCount > 0) {
        await syncMrlMetadataDefaults();
        seededDone = true;
        return;
      }

      const demoPasswordHash = await bcrypt.hash('AgroTrace@2026', 10);

      // 1. Seed 4 Role Users
      const [farmerUser] = await db
        .insert(users)
        .values({
          uid: 'demo-farmer-kandhamal',
          email: 'farmer@agrotrace.in',
          passwordHash: demoPasswordHash,
          fullName: 'Rameshwar Pradhan',
          role: 'FARMER',
          district: 'Kandhamal',
          organization: 'Kandhamal Apex Spice FPO',
          phone: '+91-94370-11223',
          languagePref: 'or',
        })
        .returning();

      const [farmerUser2] = await db
        .insert(users)
        .values({
          uid: 'demo-farmer-koraput',
          email: 'koraput.grower@agrotrace.in',
          passwordHash: demoPasswordHash,
          fullName: 'Laxmi Majhi',
          role: 'FARMER',
          district: 'Koraput',
          organization: 'Koraput Highland Organics',
          phone: '+91-94370-44556',
          languagePref: 'or',
        })
        .returning();

      const [exporterUser] = await db
        .insert(users)
        .values({
          uid: 'demo-exporter-odisha',
          email: 'exporter@agrotrace.in',
          passwordHash: demoPasswordHash,
          fullName: 'Ananya Mohanty',
          role: 'EXPORTER',
          district: 'Kandhamal',
          organization: 'Kalinga Spice Exports Pvt Ltd',
          phone: '+91-98610-33445',
          languagePref: 'en',
        })
        .returning();

      const [labUser] = await db
        .insert(users)
        .values({
          uid: 'demo-lab-odisha',
          email: 'lab@agrotrace.in',
          passwordHash: demoPasswordHash,
          fullName: 'Dr. Subrat Nayak',
          role: 'LABORATORY',
          district: 'Kandhamal',
          organization: 'Odisha State Residue Testing Lab (NABL)',
          phone: '+91-674-2550192',
          languagePref: 'en',
        })
        .returning();

      const [adminUser] = await db
        .insert(users)
        .values({
          uid: 'demo-admin-odisha',
          email: 'admin@agrotrace.in',
          passwordHash: demoPasswordHash,
          fullName: 'Satyajit Biswal',
          role: 'ADMIN',
          district: 'Kandhamal',
          organization: 'Directorate of Horticulture, Odisha',
          phone: '+91-674-2391400',
          languagePref: 'en',
        })
        .returning();

      // 2. Farmer Profiles
      await db.insert(farmerProfiles).values([
        {
          userId: farmerUser.id,
          fpoName: 'Kandhamal Apex Spice FPO',
          registrationCode: 'FPO-KND-2026-041',
          kycVerified: true,
          primaryDistrict: 'Kandhamal',
          totalAcres: 8.5,
        },
        {
          userId: farmerUser2.id,
          fpoName: 'Koraput Highland Organics',
          registrationCode: 'FPO-KPT-2026-118',
          kycVerified: true,
          primaryDistrict: 'Koraput',
          totalAcres: 6.0,
        },
      ]);

      // 3. Crops
      const [gingerCrop, turmericCrop, vegCrop] = await db
        .insert(crops)
        .values([
          {
            name: 'Ginger',
            botanicalName: 'Zingiber officinale',
            category: 'Spice',
            defaultHarvestDays: 240,
            exportDemandRegions: 'European Union, United States, UAE',
          },
          {
            name: 'Turmeric',
            botanicalName: 'Curcuma longa',
            category: 'Spice',
            defaultHarvestDays: 270,
            exportDemandRegions: 'European Union, United States, Japan',
          },
          {
            name: 'Vegetables',
            botanicalName: 'Capsicum annuum / Abelmoschus esculentus',
            category: 'Vegetable',
            defaultHarvestDays: 75,
            exportDemandRegions: 'European Union, UAE, Codex Markets',
          },
        ])
        .returning();

      // 4. Farms
      const [farmKnd1, farmKnd2, farmKpt1] = await db
        .insert(farms)
        .values([
          {
            farmerId: farmerUser.id,
            name: 'Daringbadi Terrace Spice Estate',
            district: 'Kandhamal',
            block: 'Daringbadi',
            village: 'Sirkabaju',
            latitude: 19.9032,
            longitude: 84.1336,
            totalAreaAcres: 5.0,
            organicStatus: 'NPOP Certified In-Conversion',
          },
          {
            farmerId: farmerUser.id,
            name: 'Phulbani Valley Ginger Plot',
            district: 'Kandhamal',
            block: 'Phulbani',
            village: 'Katringia',
            latitude: 20.4781,
            longitude: 84.2335,
            totalAreaAcres: 3.5,
            organicStatus: 'GAP Compliant',
          },
          {
            farmerId: farmerUser2.id,
            name: 'Semiliguda Golden Haldi Farm',
            district: 'Koraput',
            block: 'Semiliguda',
            village: 'Pottangi Road',
            latitude: 18.7115,
            longitude: 82.8529,
            totalAreaAcres: 6.0,
            organicStatus: 'NPOP Organic',
          },
        ])
        .returning();

      // 5. Farm Plots
      const [plot1, plot2, plot3] = await db
        .insert(farmPlots)
        .values([
          {
            farmId: farmKnd1.id,
            cropId: gingerCrop.id,
            plotCode: 'KND-DB-P1',
            soilType: 'Red Laterite Loam',
            irrigationType: 'Drip + Rainfed',
            areaAcres: 3.0,
          },
          {
            farmId: farmKnd2.id,
            cropId: vegCrop.id,
            plotCode: 'KND-PH-P2',
            soilType: 'Sandy Clay Loam',
            irrigationType: 'Sprinkler',
            areaAcres: 2.5,
          },
          {
            farmId: farmKpt1.id,
            cropId: turmericCrop.id,
            plotCode: 'KPT-SM-P1',
            soilType: 'Hill Red Loam',
            irrigationType: 'Rainfed Contour',
            areaAcres: 4.0,
          },
        ])
        .returning();

      // 6. Pesticides & Verified CIB&RC / ICAR Label Instructions
      const [neemPest, ridomilPest, confidorPest, bavistinPest] = await db
        .insert(pesticides)
        .values([
          {
            brandName: 'Neemazal T/S 1% EC',
            activeIngredient: 'Azadirachtin',
            formulation: '1% EC Botanical',
            category: 'Bio-pesticide',
            manufacturer: 'E.I.D. Parry (India) Ltd',
            approvedCrops: 'Ginger, Turmeric, Vegetables',
          },
          {
            brandName: 'Ridomil Gold 68% WG',
            activeIngredient: 'Metalaxyl-M',
            formulation: 'Metalaxyl-M 4% + Mancozeb 64% WG',
            category: 'Fungicide',
            manufacturer: 'Syngenta India Ltd',
            approvedCrops: 'Ginger, Vegetables',
          },
          {
            brandName: 'Confidor 17.8% SL',
            activeIngredient: 'Imidacloprid',
            formulation: '17.8% SL',
            category: 'Insecticide',
            manufacturer: 'Bayer CropScience',
            approvedCrops: 'Vegetables, Ginger',
          },
          {
            brandName: 'Bavistin 50% WP',
            activeIngredient: 'Carbendazim',
            formulation: '50% WP',
            category: 'Fungicide',
            manufacturer: 'Crystal Crop Protection',
            approvedCrops: 'Restricted for EU Spice Exports',
          },
        ])
        .returning();

      await db.insert(pesticideLabels).values([
        {
          pesticideId: neemPest.id,
          cropName: 'Ginger',
          phiDays: 3,
          maxDosagePerAcre: '400 ml/acre',
          instructions: 'Foliar spray at early shoot borer incidence; safe 3 days before harvest.',
          regulatoryRef: 'CIB&RC Label Registry #CIR-3912 (Sample Reference)',
          lastVerifiedAt: '2026-06-15',
        },
        {
          pesticideId: neemPest.id,
          cropName: 'Turmeric',
          phiDays: 3,
          maxDosagePerAcre: '400 ml/acre',
          instructions: 'Foliar spray for leaf spot / thrips; 3-day pre-harvest interval.',
          regulatoryRef: 'CIB&RC Label Registry #CIR-3912 (Sample Reference)',
          lastVerifiedAt: '2026-06-15',
        },
        {
          pesticideId: ridomilPest.id,
          cropName: 'Ginger',
          phiDays: 21,
          maxDosagePerAcre: '500 g/acre',
          instructions: 'Soil drench for rhizome rot management. Observe strict 21-day PHI.',
          regulatoryRef: 'ICAR-IISR Spice Advisory 2026 (Sample Reference)',
          lastVerifiedAt: '2026-07-10',
        },
        {
          pesticideId: confidorPest.id,
          cropName: 'Vegetables',
          phiDays: 14,
          maxDosagePerAcre: '100 ml/acre',
          instructions: 'Sucking pest control in okra/chili. Strict 14-day PHI before picking.',
          regulatoryRef: 'CIB&RC Label Registry #CIR-1108 (Sample Reference)',
          lastVerifiedAt: '2026-08-01',
        },
        {
          pesticideId: bavistinPest.id,
          cropName: 'Ginger',
          phiDays: 14,
          maxDosagePerAcre: '250 g/acre',
          instructions: 'Avoid for EU-bound consignments due to strict 0.1 mg/kg EU MRL.',
          regulatoryRef: 'EU Reg (EC) 396/2005 Advisory (Sample Reference)',
          lastVerifiedAt: '2026-08-18',
        },
      ]);

      // 7. MRL Standards (EU, US, Codex — clearly marking unavailable values as null)
      await db.insert(mrlStandards).values([
        {
          cropName: 'Ginger',
          activeIngredient: 'Azadirachtin',
          destination: 'European Union',
          mrlLimit: 1.0,
          unit: 'mg/kg',
          regulatorySource: 'EU Reg (EC) No 396/2005 (Sample Dataset)',
          effectiveDate: '2026-01-01',
          lastUpdated: '2026-09-01',
          regulatoryException: null,
          notes: 'Botanical bio-pesticide threshold for root & rhizome spices.',
        },
        {
          cropName: 'Ginger',
          activeIngredient: 'Azadirachtin',
          destination: 'United States',
          mrlLimit: 1.5,
          unit: 'mg/kg',
          regulatorySource: 'US EPA 40 CFR 180.1161 (Sample Dataset)',
          effectiveDate: '2026-01-01',
          lastUpdated: '2026-09-01',
          regulatoryException: 'EPA 40 CFR 180.1161 botanical exemption threshold; confirm dried spice dehydration basis.',
          notes: 'Exempt / high tolerance on spices under EPA exemption threshold.',
        },
        {
          cropName: 'Ginger',
          activeIngredient: 'Azadirachtin',
          destination: 'Codex Alimentarius',
          mrlLimit: null,
          unit: 'mg/kg',
          regulatorySource: 'Codex Alimentarius CCPR Database',
          effectiveDate: '2026-01-01',
          lastUpdated: '2026-09-01',
          regulatoryException: 'No established MRL in destination registry; verify importing country default tolerance.',
          notes: 'No specific Codex MRL established for Azadirachtin on dried ginger.',
        },
        {
          cropName: 'Ginger',
          activeIngredient: 'Metalaxyl-M',
          destination: 'European Union',
          mrlLimit: 0.05,
          unit: 'mg/kg',
          regulatorySource: 'EU Reg (EC) No 396/2005 (Sample Dataset)',
          effectiveDate: '2026-02-01',
          lastUpdated: '2026-10-12',
          regulatoryException: null,
          notes: 'Strict default LOQ limit (0.05 mg/kg) for rhizome spices.',
        },
        {
          cropName: 'Ginger',
          activeIngredient: 'Metalaxyl-M',
          destination: 'United States',
          mrlLimit: 0.1,
          unit: 'mg/kg',
          regulatorySource: 'US EPA 40 CFR 180.546 (Sample Dataset)',
          effectiveDate: '2026-01-15',
          lastUpdated: '2026-10-12',
          regulatoryException: null,
          notes: 'Applicable to root and tuber spice commodities.',
        },
        {
          cropName: 'Ginger',
          activeIngredient: 'Carbendazim',
          destination: 'European Union',
          mrlLimit: 0.1,
          unit: 'mg/kg',
          regulatorySource: 'EU Reg (EC) No 396/2005 (Sample Dataset)',
          effectiveDate: '2026-01-01',
          lastUpdated: '2026-10-20',
          regulatoryException: 'Strict EU Reg (EC) 396/2005 LOQ ceiling; disallowed for EU-certified organic spice consignments.',
          notes: 'High rejection risk in EU spice shipments; strict 0.1 mg/kg ceiling.',
        },
        {
          cropName: 'Turmeric',
          activeIngredient: 'Azadirachtin',
          destination: 'European Union',
          mrlLimit: 1.0,
          unit: 'mg/kg',
          regulatorySource: 'EU Reg (EC) No 396/2005 (Sample Dataset)',
          effectiveDate: '2026-01-01',
          lastUpdated: '2026-09-15',
          regulatoryException: null,
          notes: 'Permitted under organic compliance thresholds.',
        },
        {
          cropName: 'Turmeric',
          activeIngredient: 'Carbendazim',
          destination: 'European Union',
          mrlLimit: 0.1,
          unit: 'mg/kg',
          regulatorySource: 'EU Reg (EC) No 396/2005 (Sample Dataset)',
          effectiveDate: '2026-01-01',
          lastUpdated: '2026-09-15',
          regulatoryException: 'Strict EU Reg (EC) 396/2005 LOQ ceiling; disallowed for EU-certified organic spice consignments.',
          notes: 'Strict ceiling for dried turmeric rhizome imports.',
        },
        {
          cropName: 'Turmeric',
          activeIngredient: 'Metalaxyl-M',
          destination: 'Codex Alimentarius',
          mrlLimit: 0.2,
          unit: 'mg/kg',
          regulatorySource: 'Codex Alimentarius Spice Standard (Sample Dataset)',
          effectiveDate: '2026-03-01',
          lastUpdated: '2026-09-15',
          regulatoryException: null,
          notes: 'Codex reference limit for dried root spices.',
        },
        {
          cropName: 'Vegetables',
          activeIngredient: 'Imidacloprid',
          destination: 'European Union',
          mrlLimit: 0.01,
          unit: 'mg/kg',
          regulatorySource: 'EU Reg (EC) 2022/1324 (Sample Dataset)',
          effectiveDate: '2026-01-01',
          lastUpdated: '2026-10-05',
          regulatoryException: 'EU outdoor use restriction applies under Reg (EU) 2022/1324; default LOQ 0.01 mg/kg enforced.',
          notes: 'EU outdoor restriction; LOQ 0.01 mg/kg strictly enforced.',
        },
        {
          cropName: 'Vegetables',
          activeIngredient: 'Imidacloprid',
          destination: 'United States',
          mrlLimit: 1.0,
          unit: 'mg/kg',
          regulatorySource: 'US EPA 40 CFR 180.472 (Sample Dataset)',
          effectiveDate: '2026-01-01',
          lastUpdated: '2026-10-05',
          regulatoryException: null,
          notes: 'Fruiting vegetables (chili/tomato) tolerance.',
        },
        {
          cropName: 'Vegetables',
          activeIngredient: 'Azadirachtin',
          destination: 'Codex Alimentarius',
          mrlLimit: 0.5,
          unit: 'mg/kg',
          regulatorySource: 'Codex Alimentarius CCPR (Sample Dataset)',
          effectiveDate: '2026-01-01',
          lastUpdated: '2026-10-05',
          regulatoryException: null,
          notes: 'Fresh fruiting vegetables botanical reference.',
        },
      ]);

      // 8. Laboratory Record
      const [nablLab] = await db
        .insert(laboratories)
        .values({
          userId: labUser.id,
          labName: 'Odisha State Residue Testing Lab (NABL)',
          accreditationCode: 'NABL-TC-8842',
          location: 'Bhubaneswar, Odisha',
          contactEmail: 'lab@agrotrace.in',
        })
        .returning();

      // 9. Agricultural Batches (Covering GREEN, YELLOW, RED)
      const [batch1, batch2, batch3, batch4] = await db
        .insert(agriculturalBatches)
        .values([
          {
            batchCode: 'BTH-KND-GIN-2026-001',
            farmId: farmKnd1.id,
            plotId: plot1.id,
            cropId: gingerCrop.id,
            farmerId: farmerUser.id,
            plantingDate: '2026-03-15',
            expectedHarvestDate: '2026-11-18',
            actualHarvestDate: '2026-11-20',
            quantityKg: 1850,
            exportDestination: 'European Union',
            status: 'EXPORT_VERIFIED',
            qrHash: 'qr-knd-gin-2026-001',
          },
          {
            batchCode: 'BTH-KPT-TUR-2026-002',
            farmId: farmKpt1.id,
            plotId: plot3.id,
            cropId: turmericCrop.id,
            farmerId: farmerUser2.id,
            plantingDate: '2026-03-20',
            expectedHarvestDate: '2026-12-05',
            actualHarvestDate: null,
            quantityKg: 2400,
            exportDestination: 'United States',
            status: 'LAB_PENDING',
            qrHash: 'qr-kpt-tur-2026-002',
          },
          {
            batchCode: 'BTH-KND-VEG-2026-003',
            farmId: farmKnd2.id,
            plotId: plot2.id,
            cropId: vegCrop.id,
            farmerId: farmerUser.id,
            plantingDate: '2026-09-10',
            expectedHarvestDate: '2026-11-26',
            actualHarvestDate: '2026-11-27',
            quantityKg: 920,
            exportDestination: 'European Union',
            status: 'NON_COMPLIANT',
            qrHash: 'qr-knd-veg-2026-003',
          },
          {
            batchCode: 'BTH-KND-GIN-2026-004',
            farmId: farmKnd1.id,
            plotId: plot1.id,
            cropId: gingerCrop.id,
            farmerId: farmerUser.id,
            plantingDate: '2026-04-02',
            expectedHarvestDate: '2026-12-08',
            actualHarvestDate: null,
            quantityKg: 1400,
            exportDestination: 'European Union',
            status: 'ACTIVE',
            qrHash: 'qr-knd-gin-2026-004',
          },
        ])
        .returning();

      // 10. Spray Applications
      await db.insert(pesticideApplications).values([
        {
          batchId: batch1.id,
          farmId: farmKnd1.id,
          farmerId: farmerUser.id,
          pesticideId: neemPest.id,
          pesticideName: 'Neemazal T/S 1% EC',
          activeIngredient: 'Azadirachtin',
          applicationDate: '2026-11-01',
          quantityApplied: 350,
          unit: 'ml/acre',
          applicationMethod: 'Foliar Mist Spray',
          ocrVerified: true,
          phiDaysApplied: 3,
          earliestHarvestDate: '2026-11-04',
          notes: 'Verified botanical spray; PHI completed well before harvest.',
        },
        {
          batchId: batch2.id,
          farmId: farmKpt1.id,
          farmerId: farmerUser2.id,
          pesticideId: neemPest.id,
          pesticideName: 'Neemazal T/S 1% EC',
          activeIngredient: 'Azadirachtin',
          applicationDate: '2026-11-10',
          quantityApplied: 380,
          unit: 'ml/acre',
          applicationMethod: 'Knapsack Sprayer',
          ocrVerified: true,
          phiDaysApplied: 3,
          earliestHarvestDate: '2026-11-13',
          notes: 'Awaiting NABL laboratory residue analysis before US shipment.',
        },
        {
          batchId: batch3.id,
          farmId: farmKnd2.id,
          farmerId: farmerUser.id,
          pesticideId: confidorPest.id,
          pesticideName: 'Confidor 17.8% SL',
          activeIngredient: 'Imidacloprid',
          applicationDate: '2026-11-12',
          quantityApplied: 95,
          unit: 'ml/acre',
          applicationMethod: 'Foliar Spray',
          ocrVerified: true,
          phiDaysApplied: 14,
          earliestHarvestDate: '2026-11-26',
          notes: 'Lab detected Imidacloprid above 0.01 mg/kg EU LOQ threshold.',
        },
        {
          batchId: batch4.id,
          farmId: farmKnd1.id,
          farmerId: farmerUser.id,
          pesticideId: ridomilPest.id,
          pesticideName: 'Ridomil Gold 68% WG',
          activeIngredient: 'Metalaxyl-M',
          applicationDate: '2026-11-18',
          quantityApplied: 450,
          unit: 'g/acre',
          applicationMethod: 'Root Zone Drench',
          ocrVerified: true,
          phiDaysApplied: 21,
          earliestHarvestDate: '2026-12-09',
          notes: 'PHI waiting period currently active until 2026-12-09.',
        },
      ]);

      // 11. Laboratory Reports (Batch 1 PASS, Batch 3 FAIL; Batch 2 & 4 have no lab report yet -> Pending)
      await db.insert(laboratoryReports).values([
        {
          batchId: batch1.id,
          labId: nablLab.id,
          analystId: labUser.id,
          reportCode: 'LAB-OD-2026-901',
          pesticideTested: 'Neemazal T/S 1% EC',
          activeIngredient: 'Azadirachtin',
          detectedResidue: 0.02,
          unit: 'mg/kg',
          mrlLimitAtTest: 1.0,
          destination: 'European Union',
          status: 'PASS',
          testedAt: '2026-11-22',
          reportNotes: 'LC-MS/MS multi-residue screen: Azadirachtin 0.02 mg/kg, well below EU MRL 1.0 mg/kg.',
        },
        {
          batchId: batch3.id,
          labId: nablLab.id,
          analystId: labUser.id,
          reportCode: 'LAB-OD-2026-904',
          pesticideTested: 'Confidor 17.8% SL',
          activeIngredient: 'Imidacloprid',
          detectedResidue: 0.08,
          unit: 'mg/kg',
          mrlLimitAtTest: 0.01,
          destination: 'European Union',
          status: 'FAIL',
          testedAt: '2026-11-28',
          reportNotes: 'Detected Imidacloprid 0.08 mg/kg exceeds EU MRL 0.01 mg/kg. Not eligible for EU export.',
        },
      ]);

      // 12. Traceability Records
      await db.insert(traceabilityRecords).values([
        {
          batchId: batch1.id,
          qrToken: batch1.qrHash,
          farmerPrivacyMasked: true,
          scanCount: 14,
        },
        {
          batchId: batch2.id,
          qrToken: batch2.qrHash,
          farmerPrivacyMasked: true,
          scanCount: 3,
        },
        {
          batchId: batch3.id,
          qrToken: batch3.qrHash,
          farmerPrivacyMasked: true,
          scanCount: 5,
        },
        {
          batchId: batch4.id,
          qrToken: batch4.qrHash,
          farmerPrivacyMasked: true,
          scanCount: 1,
        },
      ]);

      // 13. Compliance Assessments
      await db.insert(complianceAssessments).values([
        {
          batchId: batch1.id,
          destination: 'European Union',
          overallStatus: 'GREEN',
          phiCompliant: true,
          mrlCompliant: true,
          labVerified: true,
          docsComplete: true,
          summaryReason: 'Verified: PHI complete and NABL lab residue 0.02 mg/kg within EU MRL (1.0 mg/kg).',
          assessedById: exporterUser.id,
        },
        {
          batchId: batch2.id,
          destination: 'United States',
          overallStatus: 'YELLOW',
          phiCompliant: true,
          mrlCompliant: false,
          labVerified: false,
          docsComplete: true,
          summaryReason: 'Pending: Laboratory residue report not yet submitted for US MRL verification.',
          assessedById: exporterUser.id,
        },
        {
          batchId: batch3.id,
          destination: 'European Union',
          overallStatus: 'RED',
          phiCompliant: true,
          mrlCompliant: false,
          labVerified: false,
          docsComplete: true,
          summaryReason: 'Non-compliant: Imidacloprid 0.08 mg/kg exceeds EU MRL 0.01 mg/kg.',
          assessedById: exporterUser.id,
        },
      ]);

      // 14. Notifications
      await db.insert(notifications).values([
        {
          userId: farmerUser.id,
          title: 'PHI Waiting Period Active — Ginger Batch 004',
          message: 'Ridomil Gold 68% WG applied on 2026-11-18. Earliest eligible harvest date is 2026-12-09 (9 days remaining).',
          severity: 'WARNING',
          relatedBatchCode: batch4.batchCode,
        },
        {
          userId: farmerUser.id,
          title: 'Batch Verified for EU Export',
          message: 'BTH-KND-GIN-2026-001 passed NABL residue screening (0.02 mg/kg Azadirachtin) and is cleared at Smart Export Gate.',
          severity: 'INFO',
          relatedBatchCode: batch1.batchCode,
        },
        {
          userId: farmerUser.id,
          title: 'EU MRL Exceedance Alert — Vegetables Batch 003',
          message: 'Laboratory report LAB-OD-2026-904 detected 0.08 mg/kg Imidacloprid (EU limit: 0.01 mg/kg). Batch blocked for EU export.',
          severity: 'ALERT',
          relatedBatchCode: batch3.batchCode,
        },
        {
          userId: exporterUser.id,
          title: '1 Batch Cleared, 1 Blocked at Smart Export Gate',
          message: 'BTH-KND-GIN-2026-001 is GREEN for EU shipment; BTH-KND-VEG-2026-003 flagged RED.',
          severity: 'INFO',
          relatedBatchCode: batch1.batchCode,
        },
        {
          userId: labUser.id,
          title: 'Pending Sample Analysis: Koraput Turmeric Batch',
          message: 'BTH-KPT-TUR-2026-002 is awaiting NABL residue report submission for US export compliance.',
          severity: 'WARNING',
          relatedBatchCode: batch2.batchCode,
        },
      ]);

      // 15. Audit Logs
      await db.insert(auditLogs).values([
        {
          userId: farmerUser.id,
          userEmail: farmerUser.email,
          action: 'SPRAY_LOG_CREATED',
          entityType: 'PesticideApplication',
          entityId: 'BTH-KND-GIN-2026-004',
          details: 'Logged Ridomil Gold 68% WG (Metalaxyl-M) with 21-day verified PHI.',
        },
        {
          userId: labUser.id,
          userEmail: labUser.email,
          action: 'LAB_REPORT_SUBMITTED',
          entityType: 'LaboratoryReport',
          entityId: 'LAB-OD-2026-901',
          details: 'Submitted PASS residue test for BTH-KND-GIN-2026-001 (0.02 mg/kg).',
        },
        {
          userId: exporterUser.id,
          userEmail: exporterUser.email,
          action: 'EXPORT_GATE_EVALUATED',
          entityType: 'ComplianceAssessment',
          entityId: 'BTH-KND-VEG-2026-003',
          details: 'Batch flagged RED due to EU Imidacloprid MRL exceedance.',
        },
      ]);

      seededDone = true;
    } catch (err) {
      seedPromise = null;
      console.error('Seed error:', err);
      throw err;
    }
  })();

  return seedPromise;
}

export async function logAudit(
  userId: number | null,
  userEmail: string,
  action: string,
  entityType: string,
  entityId: string,
  details: string
) {
  try {
    await db.insert(auditLogs).values({
      userId,
      userEmail,
      action,
      entityType,
      entityId,
      details,
    });
  } catch (err) {
    console.error('Audit log insert failed:', err);
  }
}

export async function getCropByName(name: string) {
  const [crop] = await db.select().from(crops).where(eq(crops.name, name)).limit(1);
  return crop;
}
