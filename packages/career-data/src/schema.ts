import { z } from 'zod';

export const ROLE_CATEGORIES = [
  'product',
  'design',
  'engineering',
  'ai-data',
  'business',
] as const;

export type RoleCategory = (typeof ROLE_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<RoleCategory, string> = {
  product: '产品 / 运营',
  design: '设计 / 美术',
  engineering: '研发',
  'ai-data': 'AI / 数据 / 评测',
  business: '商业 / 职能',
};

export const TAXONOMY_STATUSES = ['canonical', 'sub-role', 'alias', 'provisional'] as const;
export const COMPLETENESS_VALUES = ['profile', 'catalog'] as const;
export const DATA_STATUSES = ['mock', 'verified'] as const;

export const roleRecordSchema = z.object({
  roleId: z.string().min(1),
  displayName: z.string().min(1),
  aliases: z.array(z.string()),
  category: z.enum(ROLE_CATEGORIES),
  parentRoleId: z.string().nullable(),
  taxonomyStatus: z.enum(TAXONOMY_STATUSES),
  completeness: z.enum(COMPLETENESS_VALUES),
  dataStatus: z.enum(DATA_STATUSES),
  shortDescription: z.string().min(1),
});

export const roleProfileSchema = z.object({
  roleId: z.string().min(1),
  summary: z.string().min(1),
  responsibilities: z.array(z.string()).min(1),
  skills: z.array(z.string()).min(1),
  deliverables: z.array(z.string()).min(1),
  collaborators: z.array(z.string()),
  variants: z.array(z.string()),
  growthPaths: z.array(z.string()),
  sourceIds: z.array(z.string()).min(1),
  reviewStatus: z.enum(['mock', 'reviewed']),
  dataStatus: z.enum(DATA_STATUSES),
  mockNote: z.string(),
});

export const sourceRecordSchema = z.object({
  sourceId: z.string().min(1),
  publisher: z.string().min(1),
  url: z.string().nullable(),
  publishedAt: z.string().nullable(),
  collectedAt: z.string().min(1),
  trust: z.enum(['mock', 'high', 'medium', 'low']),
  verification: z.enum(['mock', 'verified', 'unverified']),
  note: z.string(),
});

export const salaryObservationSchema = z.object({
  observationId: z.string(),
  roleId: z.string(),
  region: z.string(),
  period: z.string(),
  currency: z.string(),
  basis: z.string(),
  sampleDefinition: z.string(),
  valueMin: z.number().nullable(),
  valueMax: z.number().nullable(),
  sourceId: z.string(),
  comparable: z.boolean(),
});

export type RoleRecord = z.infer<typeof roleRecordSchema>;
export type RoleProfile = z.infer<typeof roleProfileSchema>;
export type SourceRecord = z.infer<typeof sourceRecordSchema>;
export type SalaryObservation = z.infer<typeof salaryObservationSchema>;

export const datasetMetaSchema = z.object({
  datasetId: z.string(),
  label: z.string(),
  description: z.string(),
  dataStatus: z.enum(DATA_STATUSES),
  roleCount: z.number(),
  profileCount: z.number(),
  sourceCount: z.number(),
  note: z.string(),
});

export type DatasetMeta = z.infer<typeof datasetMetaSchema>;
