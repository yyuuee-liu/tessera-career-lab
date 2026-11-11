export {
  CATEGORY_LABELS,
  ROLE_CATEGORIES,
  roleRecordSchema,
  roleProfileSchema,
  sourceRecordSchema,
  salaryObservationSchema,
  datasetMetaSchema,
} from './schema';
export type {
  DatasetMeta,
  RoleCategory,
  RoleProfile,
  RoleRecord,
  SalaryObservation,
  SourceRecord,
} from './schema';
export {
  DATASET_META,
  buildComparison,
  buildDecisionAnalysis,
  buildPreparationSeed,
  categoryLabel,
  getProfile,
  getRole,
  getRoles,
  getSalaryObservations,
  getSource,
  getSourcesForRole,
  listProfiles,
  listRoles,
  mergePreparationItems,
  searchRoles,
} from './repository';
export type {
  ComparisonCell,
  ComparisonRow,
  DecisionItem,
  DecisionPreferences,
  DecisionStatus,
  PreparationSeedItem,
  RoleDecisionAnalysis,
} from './repository';
export { MOCK_DATASET_ID, MOCK_SOURCE, MOCK_SOURCES } from './seed';
