/**
 * China-first source registry.
 *
 * Values below are a hand-curated snapshot of the Shenzhen 2025 wage report.
 * They are occupation-level proxies, not target-role market salaries. Nothing
 * in this module may be promoted to a target-role salary without an explicit
 * mapping and user-visible disclaimer.
 */

export type ChinaSourceKind =
  | 'official-salary-report'
  | 'official-occupation-classification'
  | 'user-jd'
  | 'deferred-official-query';

export type MappingConfidence = 'low' | 'medium';

export interface ChinaDataSource {
  sourceId: string;
  kind: ChinaSourceKind;
  label: string;
  publisher: string;
  url: string;
  documentUrl?: string;
  region: string;
  observedPeriod: string;
  publishedAt: string;
  granularity: string;
  updateFrequency: string;
  access: string;
  license: string;
  status: 'registered' | 'deferred';
  note: string;
}

export interface ChinaOccupationMapping {
  roleId: string;
  sourceId: string;
  occupationName: string;
  occupationCode: null;
  matchType: 'proxy';
  confidence: MappingConfidence;
  confidenceScore: number;
  rationale: string;
  limitation: string;
}

export interface ChinaSalaryBenchmark {
  sourceId: string;
  roleId: string;
  occupationName: string;
  region: string;
  period: string;
  currency: 'CNY';
  unit: '元/人·年';
  p10: number;
  p25: number;
  p50: number;
  p75: number;
  p90: number;
  proxy: true;
  confidence: MappingConfidence;
  limitation: string;
  sourceNote: string;
}

export const CHINA_DATA_SOURCES: ChinaDataSource[] = [
  {
    sourceId: 'src-sz-2025-wage',
    kind: 'official-salary-report',
    label: '深圳市 2025 年人力资源市场工资价位及行业人工成本信息',
    publisher: '深圳市人力资源和社会保障局',
    url: 'https://hrss.sz.gov.cn/xxgk/tjsj/zxtj/content/post_12735120.html',
    documentUrl: 'https://hrss.sz.gov.cn/attachment/1/1703/1703629/12735120.pdf',
    region: '深圳市',
    observedPeriod: '2024-01-01/2024-12-31',
    publishedAt: '2026-04-14',
    granularity: '职业细类 / 160 个职业细类 / 112 个市场岗位映射',
    updateFrequency: '年度',
    access: '官网公开 PDF 下载',
    license: '政府公开信息；未发现开放数据许可；需注明来源，商业再分发前需确认',
    status: 'registered',
    note: 'P10/P25/P50/P75/P90 为年度工资价位，单位为元/人·年；企业样本量≥20、员工样本量≥100。',
  },
  {
    sourceId: 'src-cn-classification-2022',
    kind: 'official-occupation-classification',
    label: '中华人民共和国职业分类大典（2022 年版）',
    publisher: '人力资源和社会保障部 / 国家市场监督管理总局 / 国家统计局',
    url: 'https://www.ncss.cn/ncss/jydt/jy/202207/20220714/2202274779.html',
    region: '中国',
    observedPeriod: '2022 版',
    publishedAt: '2022-07-14',
    granularity: '8 大类 / 79 中类 / 449 小类 / 1636 个职业细类；97 个数字职业',
    updateFrequency: '不定期修订',
    access: '官方公示、技能人才评价工作网查询',
    license: '公开出版物/查询系统；未发现开放 API 或开放数据许可',
    status: 'registered',
    note: '用于职业编码、职责和标准框架；部分职业没有国家职业技能标准。',
  },
  {
    sourceId: 'src-bj-quarterly-wage',
    kind: 'deferred-official-query',
    label: '北京市人力资源市场薪酬数据季度报告',
    publisher: '北京市人力资源和社会保障局',
    url: 'https://www.beijing.gov.cn/fuwu/bmfw/sy/jrts/202601/t20260110_4416782.html',
    region: '北京市',
    observedPeriod: '季度',
    publishedAt: '2026-01-10',
    granularity: '重点产业 / 群体 / 部分岗位',
    updateFrequency: '季度',
    access: '劳动关系网上服务系统查询；未发现批量导出',
    license: '公开查询；未确认批量使用授权；映射表需向发布机构确认',
    status: 'deferred',
    note: '本阶段暂缓接入；先人工查询/合作授权，不做抓取。',
  },
];

export const CHINA_OCCUPATION_MAPPINGS: ChinaOccupationMapping[] = [
  {
    roleId: 'technical-artist',
    sourceId: 'src-sz-2025-wage',
    occupationName: '动画设计人员',
    occupationCode: null,
    matchType: 'proxy',
    confidence: 'medium',
    confidenceScore: 0.55,
    rationale: '深圳报告的市场映射包含 3D 设计、特效设计、动漫设计；与 TA 的视觉/管线工作部分重合。',
    limitation: '不是技术美术的独立职业细类，不能代表 TA 市场薪资。',
  },
  {
    roleId: 'game-designer',
    sourceId: 'src-sz-2025-wage',
    occupationName: '数字技术工程技术人员',
    occupationCode: null,
    matchType: 'proxy',
    confidence: 'low',
    confidenceScore: 0.25,
    rationale: '游戏策划没有独立同名细类；数字技术工程技术人员仅覆盖部分技术与内容岗位。',
    limitation: '代理度低，只可作为宽泛技术岗位背景，不能作为游戏策划薪资结论。',
  },
  {
    roleId: 'ai-product-manager',
    sourceId: 'src-sz-2025-wage',
    occupationName: '产品设计工程技术人员',
    occupationCode: null,
    matchType: 'proxy',
    confidence: 'low',
    confidenceScore: 0.3,
    rationale: '报告中有产品设计/产品工程技术岗位，但没有 AI 产品经理的同名细类。',
    limitation: '不覆盖 AI 产品经理的产品策略、模型能力和业务指标职责。',
  },
  {
    roleId: 'ux-designer',
    sourceId: 'src-sz-2025-wage',
    occupationName: '视觉传达设计人员',
    occupationCode: null,
    matchType: 'proxy',
    confidence: 'low',
    confidenceScore: 0.3,
    rationale: '报告中没有 UX 独立细类；视觉传达设计仅覆盖部分界面/视觉工作。',
    limitation: '不覆盖用户研究、信息架构和交互设计职责。',
  },
];

const SZ_LIMITATION = '深圳市、2024 调查期、职业细类聚合；目标岗位为代理映射，不是目标岗位真实薪资。';

export const CHINA_SALARY_BENCHMARKS: ChinaSalaryBenchmark[] = [
  {
    sourceId: 'src-sz-2025-wage',
    roleId: 'technical-artist',
    occupationName: '动画设计人员',
    region: '深圳市',
    period: '2024',
    currency: 'CNY',
    unit: '元/人·年',
    p10: 61300,
    p25: 87400,
    p50: 126100,
    p75: 180000,
    p90: 228000,
    proxy: true,
    confidence: 'medium',
    limitation: SZ_LIMITATION,
    sourceNote: '深圳市 2025 年人力资源市场工资价位及行业人工成本信息，职业细类表。',
  },
  {
    sourceId: 'src-sz-2025-wage',
    roleId: 'game-designer',
    occupationName: '数字技术工程技术人员',
    region: '深圳市',
    period: '2024',
    currency: 'CNY',
    unit: '元/人·年',
    p10: 100800,
    p25: 144000,
    p50: 215686,
    p75: 326208,
    p90: 500257,
    proxy: true,
    confidence: 'low',
    limitation: SZ_LIMITATION,
    sourceNote: '深圳市 2025 年人力资源市场工资价位及行业人工成本信息，职业细类表。',
  },
  {
    sourceId: 'src-sz-2025-wage',
    roleId: 'ai-product-manager',
    occupationName: '产品设计工程技术人员',
    region: '深圳市',
    period: '2024',
    currency: 'CNY',
    unit: '元/人·年',
    p10: 76650,
    p25: 101068,
    p50: 141395,
    p75: 222342,
    p90: 298406,
    proxy: true,
    confidence: 'low',
    limitation: SZ_LIMITATION,
    sourceNote: '深圳市 2025 年人力资源市场工资价位及行业人工成本信息，职业细类表。',
  },
  {
    sourceId: 'src-sz-2025-wage',
    roleId: 'ux-designer',
    occupationName: '视觉传达设计人员',
    region: '深圳市',
    period: '2024',
    currency: 'CNY',
    unit: '元/人·年',
    p10: 84000,
    p25: 108000,
    p50: 153100,
    p75: 180000,
    p90: 249994,
    proxy: true,
    confidence: 'low',
    limitation: SZ_LIMITATION,
    sourceNote: '深圳市 2025 年人力资源市场工资价位及行业人工成本信息，职业细类表。',
  },
];

export function getChinaSource(sourceId: string): ChinaDataSource | undefined {
  return CHINA_DATA_SOURCES.find((source) => source.sourceId === sourceId);
}

export function getChinaMapping(roleId: string): ChinaOccupationMapping | undefined {
  return CHINA_OCCUPATION_MAPPINGS.find((mapping) => mapping.roleId === roleId);
}

export function getChinaSalaryBenchmark(roleId: string): ChinaSalaryBenchmark | undefined {
  return CHINA_SALARY_BENCHMARKS.find((benchmark) => benchmark.roleId === roleId);
}
