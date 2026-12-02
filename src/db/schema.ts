import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

// 1. Users
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'),
  fullName: text('full_name').notNull(),
  role: text('role').notNull().default('FARMER'), // FARMER | EXPORTER | LABORATORY | ADMIN
  district: text('district').default('Kandhamal'),
  organization: text('organization'),
  phone: text('phone'),
  languagePref: text('language_pref').notNull().default('en'), // en | hi | or
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 2. FarmerProfile
export const farmerProfiles = pgTable('farmer_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  fpoName: text('fpo_name'),
  registrationCode: text('registration_code').notNull().unique(),
  kycVerified: boolean('kyc_verified').notNull().default(false),
  primaryDistrict: text('primary_district').notNull().default('Kandhamal'),
  totalAcres: doublePrecision('total_acres').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 3. Farm
export const farms = pgTable('farms', {
  id: serial('id').primaryKey(),
  farmerId: integer('farmer_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  district: text('district').notNull(), // Kandhamal | Koraput
  block: text('block').notNull(),
  village: text('village').notNull(),
  latitude: doublePrecision('latitude').notNull(),
  longitude: doublePrecision('longitude').notNull(),
  totalAreaAcres: doublePrecision('total_area_acres').notNull(),
  organicStatus: text('organic_status').notNull().default('Conventional'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 4. Crop
export const crops = pgTable('crops', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  botanicalName: text('botanical_name').notNull(),
  category: text('category').notNull(), // Spice | Vegetable
  defaultHarvestDays: integer('default_harvest_days').notNull(),
  exportDemandRegions: text('export_demand_regions').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 5. FarmPlot
export const farmPlots = pgTable('farm_plots', {
  id: serial('id').primaryKey(),
  farmId: integer('farm_id')
    .references(() => farms.id, { onDelete: 'cascade' })
    .notNull(),
  cropId: integer('crop_id').references(() => crops.id),
  plotCode: text('plot_code').notNull(),
  soilType: text('soil_type').notNull(),
  irrigationType: text('irrigation_type').notNull(),
  areaAcres: doublePrecision('area_acres').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 6. AgriculturalBatch
export const agriculturalBatches = pgTable('agricultural_batches', {
  id: serial('id').primaryKey(),
  batchCode: text('batch_code').notNull().unique(),
  farmId: integer('farm_id')
    .references(() => farms.id, { onDelete: 'cascade' })
    .notNull(),
  plotId: integer('plot_id').references(() => farmPlots.id),
  cropId: integer('crop_id')
    .references(() => crops.id)
    .notNull(),
  farmerId: integer('farmer_id')
    .references(() => users.id)
    .notNull(),
  plantingDate: text('planting_date').notNull(), // YYYY-MM-DD
  expectedHarvestDate: text('expected_harvest_date').notNull(),
  actualHarvestDate: text('actual_harvest_date'),
  quantityKg: doublePrecision('quantity_kg').notNull(),
  exportDestination: text('export_destination').notNull().default('European Union'),
  status: text('status').notNull().default('ACTIVE'), // ACTIVE | HARVEST_READY | LAB_PENDING | EXPORT_VERIFIED | NON_COMPLIANT
  qrHash: text('qr_hash').notNull().unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 7. Pesticide
export const pesticides = pgTable('pesticides', {
  id: serial('id').primaryKey(),
  brandName: text('brand_name').notNull(),
  activeIngredient: text('active_ingredient').notNull(),
  formulation: text('formulation').notNull(),
  category: text('category').notNull(), // Fungicide | Insecticide | Bio-pesticide | Herbicide
  manufacturer: text('manufacturer').notNull(),
  approvedCrops: text('approved_crops').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 8. PesticideLabel (Verified PHI & Dosage Reference)
export const pesticideLabels = pgTable('pesticide_labels', {
  id: serial('id').primaryKey(),
  pesticideId: integer('pesticide_id')
    .references(() => pesticides.id, { onDelete: 'cascade' })
    .notNull(),
  cropName: text('crop_name').notNull(),
  phiDays: integer('phi_days').notNull(),
  maxDosagePerAcre: text('max_dosage_per_acre').notNull(),
  instructions: text('instructions').notNull(),
  regulatoryRef: text('regulatory_ref').notNull(),
  lastVerifiedAt: text('last_verified_at').notNull(),
});

// 9. PesticideApplication (Smart Spray Logger)
export const pesticideApplications = pgTable('pesticide_applications', {
  id: serial('id').primaryKey(),
  batchId: integer('batch_id')
    .references(() => agriculturalBatches.id, { onDelete: 'cascade' })
    .notNull(),
  farmId: integer('farm_id')
    .references(() => farms.id, { onDelete: 'cascade' })
    .notNull(),
  farmerId: integer('farmer_id')
    .references(() => users.id)
    .notNull(),
  pesticideId: integer('pesticide_id').references(() => pesticides.id),
  pesticideName: text('pesticide_name').notNull(),
  activeIngredient: text('active_ingredient').notNull(),
  applicationDate: text('application_date').notNull(), // YYYY-MM-DD
  quantityApplied: doublePrecision('quantity_applied').notNull(),
  unit: text('unit').notNull().default('ml/acre'),
  applicationMethod: text('application_method').notNull(),
  labelImageData: text('label_image_data'),
  ocrExtractedJson: jsonb('ocr_extracted_json'),
  ocrVerified: boolean('ocr_verified').notNull().default(false),
  phiDaysApplied: integer('phi_days_applied'),
  earliestHarvestDate: text('earliest_harvest_date'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 10. MRLStandard
export const mrlStandards = pgTable('mrl_standards', {
  id: serial('id').primaryKey(),
  cropName: text('crop_name').notNull(),
  activeIngredient: text('active_ingredient').notNull(),
  destination: text('destination').notNull(), // European Union | United States | Codex Alimentarius
  mrlLimit: doublePrecision('mrl_limit'), // null means Data Unavailable
  unit: text('unit').notNull().default('mg/kg'),
  regulatorySource: text('regulatory_source').notNull(),
  effectiveDate: text('effective_date').notNull().default('2026-01-01'),
  lastUpdated: text('last_updated').notNull(),
  regulatoryException: text('regulatory_exception'),
  notes: text('notes'),
});

// 11. Laboratory
export const laboratories = pgTable('laboratories', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  labName: text('lab_name').notNull(),
  accreditationCode: text('accreditation_code').notNull(),
  location: text('location').notNull(),
  contactEmail: text('contact_email').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 12. LaboratoryReport
export const laboratoryReports = pgTable('laboratory_reports', {
  id: serial('id').primaryKey(),
  batchId: integer('batch_id')
    .references(() => agriculturalBatches.id, { onDelete: 'cascade' })
    .notNull(),
  labId: integer('lab_id').references(() => laboratories.id),
  analystId: integer('analyst_id')
    .references(() => users.id)
    .notNull(),
  reportCode: text('report_code').notNull().unique(),
  pesticideTested: text('pesticide_tested').notNull(),
  activeIngredient: text('active_ingredient').notNull(),
  detectedResidue: doublePrecision('detected_residue').notNull(),
  unit: text('unit').notNull().default('mg/kg'),
  mrlLimitAtTest: doublePrecision('mrl_limit_at_test'),
  destination: text('destination').notNull(),
  status: text('status').notNull(), // PASS | FAIL | PENDING
  testedAt: text('tested_at').notNull(),
  reportNotes: text('report_notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 13. TraceabilityRecord
export const traceabilityRecords = pgTable('traceability_records', {
  id: serial('id').primaryKey(),
  batchId: integer('batch_id')
    .references(() => agriculturalBatches.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  qrToken: text('qr_token').notNull().unique(),
  farmerPrivacyMasked: boolean('farmer_privacy_masked').notNull().default(true),
  scanCount: integer('scan_count').notNull().default(0),
  lastScannedAt: timestamp('last_scanned_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 14. ComplianceAssessment
export const complianceAssessments = pgTable('compliance_assessments', {
  id: serial('id').primaryKey(),
  batchId: integer('batch_id')
    .references(() => agriculturalBatches.id, { onDelete: 'cascade' })
    .notNull(),
  destination: text('destination').notNull(),
  overallStatus: text('overall_status').notNull(), // GREEN | YELLOW | RED
  phiCompliant: boolean('phi_compliant').notNull(),
  mrlCompliant: boolean('mrl_compliant').notNull(),
  labVerified: boolean('lab_verified').notNull(),
  docsComplete: boolean('docs_complete').notNull(),
  summaryReason: text('summary_reason').notNull(),
  assessedById: integer('assessed_by_id').references(() => users.id),
  assessedAt: timestamp('assessed_at').defaultNow().notNull(),
});

// 15. Notification
export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  message: text('message').notNull(),
  severity: text('severity').notNull().default('INFO'), // INFO | WARNING | ALERT
  isRead: boolean('is_read').notNull().default(false),
  relatedBatchCode: text('related_batch_code'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 16. AuditLog
export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id),
  userEmail: text('user_email').notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull(),
  details: text('details').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Relations
export const usersRelations = relations(users, ({ one, many }) => ({
  farmerProfile: one(farmerProfiles, {
    fields: [users.id],
    references: [farmerProfiles.userId],
  }),
  farms: many(farms),
  batches: many(agriculturalBatches),
  notifications: many(notifications),
}));

export const farmerProfilesRelations = relations(farmerProfiles, ({ one }) => ({
  user: one(users, {
    fields: [farmerProfiles.userId],
    references: [users.id],
  }),
}));

export const farmsRelations = relations(farms, ({ one, many }) => ({
  farmer: one(users, {
    fields: [farms.farmerId],
    references: [users.id],
  }),
  plots: many(farmPlots),
  batches: many(agriculturalBatches),
  applications: many(pesticideApplications),
}));

export const farmPlotsRelations = relations(farmPlots, ({ one }) => ({
  farm: one(farms, {
    fields: [farmPlots.farmId],
    references: [farms.id],
  }),
  crop: one(crops, {
    fields: [farmPlots.cropId],
    references: [crops.id],
  }),
}));

export const batchesRelations = relations(agriculturalBatches, ({ one, many }) => ({
  farm: one(farms, {
    fields: [agriculturalBatches.farmId],
    references: [farms.id],
  }),
  crop: one(crops, {
    fields: [agriculturalBatches.cropId],
    references: [crops.id],
  }),
  farmer: one(users, {
    fields: [agriculturalBatches.farmerId],
    references: [users.id],
  }),
  applications: many(pesticideApplications),
  labReports: many(laboratoryReports),
  assessments: many(complianceAssessments),
}));

export const pesticideApplicationsRelations = relations(pesticideApplications, ({ one }) => ({
  batch: one(agriculturalBatches, {
    fields: [pesticideApplications.batchId],
    references: [agriculturalBatches.id],
  }),
  farm: one(farms, {
    fields: [pesticideApplications.farmId],
    references: [farms.id],
  }),
  farmer: one(users, {
    fields: [pesticideApplications.farmerId],
    references: [users.id],
  }),
  pesticide: one(pesticides, {
    fields: [pesticideApplications.pesticideId],
    references: [pesticides.id],
  }),
}));

export const laboratoryReportsRelations = relations(laboratoryReports, ({ one }) => ({
  batch: one(agriculturalBatches, {
    fields: [laboratoryReports.batchId],
    references: [agriculturalBatches.id],
  }),
  lab: one(laboratories, {
    fields: [laboratoryReports.labId],
    references: [laboratories.id],
  }),
  analyst: one(users, {
    fields: [laboratoryReports.analystId],
    references: [users.id],
  }),
}));

export const complianceAssessmentsRelations = relations(complianceAssessments, ({ one }) => ({
  batch: one(agriculturalBatches, {
    fields: [complianceAssessments.batchId],
    references: [agriculturalBatches.id],
  }),
  assessedBy: one(users, {
    fields: [complianceAssessments.assessedById],
    references: [users.id],
  }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(users, {
    fields: [notifications.userId],
    references: [users.id],
  }),
}));
