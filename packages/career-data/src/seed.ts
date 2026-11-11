import type {
  DatasetMeta,
  RoleProfile,
  RoleRecord,
  SalaryObservation,
  SourceRecord,
} from './schema';

/**
 * Phase 1 mock dataset.
 *
 * Every record is explicitly labelled `dataStatus: 'mock'`. Nothing here is
 * presented as verified career research, and there are deliberately no salary
 * observations. Phase 2 replaces these records with sourced profiles.
 */

export const MOCK_DATASET_ID = 'tessera-phase1-mock';

export const MOCK_SOURCE: SourceRecord = {
  sourceId: 'src-mock-phase1',
  publisher: 'Tessera Phase 1 Mock Fixture',
  url: null,
  publishedAt: null,
  collectedAt: '2026-11-11T00:00:00.000Z',
  trust: 'mock',
  verification: 'mock',
  note: '交互验证用示例来源，不是真实职业研究资料。',
};

export const MOCK_SOURCES: SourceRecord[] = [MOCK_SOURCE];

const MOCK_PROFILE_NOTE =
  'Phase 1 示例画像，用于验证流程与交互，不代表真实职业研究结论。';

function role(
  roleId: string,
  displayName: string,
  aliases: string[],
  category: RoleRecord['category'],
  shortDescription: string,
  completeness: RoleRecord['completeness'] = 'catalog',
  parentRoleId: string | null = null,
  taxonomyStatus: RoleRecord['taxonomyStatus'] = 'canonical',
): RoleRecord {
  return {
    roleId,
    displayName,
    aliases,
    category,
    parentRoleId,
    taxonomyStatus,
    completeness,
    dataStatus: 'mock',
    shortDescription,
  };
}

export const MOCK_ROLES: RoleRecord[] = [
  role('product-manager', '产品经理', ['PM', 'Product Manager'], 'product', '把用户问题转化为产品方案，并推动跨团队交付。', 'profile'),
  role('ai-product-manager', 'AI 产品经理', ['AI PM'], 'product', '定义 AI 能力的产品边界、评估方式与落地场景。'),
  role('growth-product-manager', '增长产品经理', ['Growth PM'], 'product', '围绕拉新、激活、留存设计实验与增长路径。'),
  role('user-researcher', '用户研究员', ['UR', 'User Researcher'], 'product', '通过访谈、观察和实验理解用户需求。', 'profile'),
  role('project-manager', '项目经理', ['PJM'], 'product', '协调范围、进度、风险与跨团队协作。'),

  role('technical-artist', '技术美术', ['TA', 'Technical Artist'], 'design', '在美术与工程之间搭建可执行的生产管线和视觉方案。', 'profile'),
  role('game-designer', '游戏策划', ['Game Designer', '策划'], 'design', '设计玩法、系统与内容节奏，并验证玩家体验。', 'profile'),
  role('ai-art-evaluator', 'AI 美术模型评测', ['AI Art Evaluator', '模型评测'], 'design', '评估生成式美术模型在风格、一致性和可控性上的表现。', 'profile', 'technical-artist', 'sub-role'),
  role('ux-designer', 'UX 设计师', ['UX', '交互设计师'], 'design', '设计用户流程、信息架构与交互原型。', 'profile'),
  role('ui-designer', 'UI 设计师', ['UI', '界面设计师'], 'design', '构建界面视觉、组件规范与设计交付。'),
  role('visual-designer', '视觉设计师', ['Visual Designer'], 'design', '负责品牌视觉、平面与数字媒介的视觉表达。'),
  role('3d-artist', '3D 美术', ['3D Artist', '模型师'], 'design', '制作三维模型、材质与场景资产。'),
  role('motion-designer', '动效设计师', ['Motion Designer'], 'design', '设计界面动效、品牌动态与交互反馈。'),

  role('frontend-engineer', '前端工程师', ['FE', 'Frontend Engineer'], 'engineering', '实现 Web 界面、交互与前端工程体系。', 'profile'),
  role('backend-engineer', '后端工程师', ['BE', 'Backend Engineer'], 'engineering', '设计服务端接口、数据流与系统可靠性。'),
  role('data-engineer', '数据工程师', ['Data Engineer'], 'engineering', '搭建数据管道、仓库与数据质量体系。'),
  role('algorithm-engineer', '算法工程师', ['Algorithm Engineer'], 'engineering', '训练、评估与部署算法模型。'),
  role('qa-engineer', '测试工程师', ['QA', 'QA Engineer'], 'engineering', '设计测试策略，保障产品质量与发布稳定性。'),
  role('technical-writer', '技术文档工程师', ['Technical Writer'], 'engineering', '把复杂技术能力转化为可用的文档与示例。'),

  role('data-analyst', '数据分析师', ['DA', 'Data Analyst'], 'ai-data', '用数据回答业务问题，设计指标与分析方法。', 'profile'),
  role('ml-engineer', '机器学习工程师', ['MLE', 'ML Engineer'], 'ai-data', '把模型能力工程化，关注训练、推理与评估。'),
  role('ai-eval-engineer', 'AI 评测工程师', ['AI Evaluation Engineer'], 'ai-data', '设计模型评测集、指标与人工评估流程。'),
  role('data-annotation-ops', '数据标注运营', ['标注运营'], 'ai-data', '组织标注规范、人员与质量控制。'),
  role('prompt-engineer', '提示词工程师', ['Prompt Engineer'], 'ai-data', '设计、测试并迭代模型提示与评估方案。', 'catalog', null, 'provisional'),

  role('operations', '运营', ['Operations'], 'business', '围绕业务目标设计日常运营动作与机制。'),
  role('content-operations', '内容运营', ['Content Ops'], 'business', '规划内容供给、分发与社区氛围。'),
  role('brand-marketing', '品牌营销', ['Brand Marketing'], 'business', '构建品牌叙事、传播活动与用户心智。'),
  role('business-analyst', '商业分析师', ['BA', 'Business Analyst'], 'business', '分析市场、商业模式与经营指标。'),
  role('solution-consultant', '解决方案顾问', ['Solution Consultant'], 'business', '把客户问题映射为可落地的产品或服务方案。'),
  role('recruiter', '招聘', ['Recruiter', 'HR'], 'business', '理解岗位需求，评估候选人与组织匹配。'),
  role('finance-analyst', '财务分析', ['FP&A'], 'business', '分析收入、成本与经营预算。'),
  role('customer-success', '客户成功', ['CS', 'Customer Success'], 'business', '帮助客户持续获得产品价值并维护长期关系。'),
];

function profile(
  roleId: string,
  summary: string,
  responsibilities: string[],
  skills: string[],
  deliverables: string[],
  collaborators: string[],
  variants: string[],
  growthPaths: string[],
): RoleProfile {
  return {
    roleId,
    summary,
    responsibilities,
    skills,
    deliverables,
    collaborators,
    variants,
    growthPaths,
    sourceIds: [MOCK_SOURCE.sourceId],
    reviewStatus: 'mock',
    dataStatus: 'mock',
    mockNote: MOCK_PROFILE_NOTE,
  };
}

export const MOCK_PROFILES: RoleProfile[] = [
  profile(
    'technical-artist',
    '在美术与工程之间工作，把视觉目标翻译成可落地的工具、管线与性能约束。',
    [
      '与美术和工程一起定义内容生产管线与资产规范。',
      '排查渲染、性能与工具链问题，提供可复用的解决方案。',
      '把重复劳动沉淀为工具或自动化流程。',
    ],
    ['着色器基础', 'DCC 工具链', '性能分析', '脚本与工具开发', '跨团队沟通'],
    ['管线工具', '性能分析报告', '资产规范文档'],
    ['美术', '客户端工程', 'TA 团队'],
    ['偏渲染的 TA', '偏工具链的 TA', '偏内容的 TA'],
    ['资深 TA', '技术美术负责人', '图形/工具方向专家'],
  ),
  profile(
    'game-designer',
    '设计玩法、系统与内容节奏，用可验证的规则创造玩家体验。',
    [
      '拆解目标体验，设计核心循环与系统规则。',
      '编写可执行的策划案并与程序、美术对齐。',
      '通过测试、数据和玩家反馈迭代体验。',
    ],
    ['玩法拆解', '系统设计', '数值与节奏', '文档表达', '玩家研究'],
    ['玩法策划案', '系统配置表', '体验测试报告'],
    ['程序', '美术', '数据分析', '运营'],
    ['系统策划', '关卡策划', '剧情/内容策划'],
    ['主策划', '制作人', '体验设计方向'],
  ),
  profile(
    'ai-art-evaluator',
    '用可复现的评测方法判断生成式美术模型在真实生产场景中的可用性。',
    [
      '定义风格一致性、可控性与生产可用性的评测维度。',
      '组织人工评测与对比实验，记录失败案例。',
      '把评测结论反馈给模型、产品与美术团队。',
    ],
    ['生成式模型理解', '评测设计', '美术判断', '数据分析', '案例拆解'],
    ['评测集', '模型对比报告', '失败案例分析'],
    ['算法', '美术', '产品', '数据标注'],
    ['偏美术判断', '偏评测方法', '偏产品落地'],
    ['评测负责人', 'AI 美术产品', '模型质量方向'],
  ),
  profile(
    'product-manager',
    '在用户问题、业务目标和工程约束之间做取舍，并推动方案落地。',
    [
      '发现并验证用户问题，定义产品机会。',
      '写清楚方案边界、指标与取舍，推动跨团队交付。',
      '基于数据和反馈持续迭代。',
    ],
    ['问题定义', '需求分析', '数据分析', '跨团队协作', '产品文档'],
    ['产品方案', '需求文档', '指标与复盘'],
    ['设计', '工程', '运营', '业务'],
    ['B 端产品', 'C 端产品', '平台产品'],
    ['高级产品经理', '产品负责人', '业务方向'],
  ),
  profile(
    'ux-designer',
    '把模糊的用户需求转化为清晰、可验证的交互流程。',
    [
      '通过访谈和观察理解用户任务与阻碍。',
      '设计信息架构、用户流程与交互原型。',
      '用可用性测试验证方案并推动落地。',
    ],
    ['用户访谈', '信息架构', '交互原型', '可用性测试', '设计表达'],
    ['用户流程图', '交互原型', '可用性测试报告'],
    ['产品', 'UI 设计', '前端工程', '用户研究'],
    ['交互设计', '体验设计', '服务设计'],
    ['资深 UX', '设计负责人', '体验策略'],
  ),
  profile(
    'data-analyst',
    '用数据把业务问题变成可验证的假设和可行动的建议。',
    [
      '定义指标口径，搭建分析框架。',
      '用 SQL、可视化和实验分析回答业务问题。',
      '把结论翻译成业务方可执行的建议。',
    ],
    ['SQL', '指标体系', '实验分析', '可视化', '业务理解'],
    ['分析报告', '指标看板', '实验复盘'],
    ['产品', '运营', '数据工程', '业务负责人'],
    ['产品分析', '增长分析', '商业分析'],
    ['高级分析师', '数据负责人', '业务策略'],
  ),
  profile(
    'frontend-engineer',
    '把设计稿和产品需求实现为稳定、可维护的 Web 体验。',
    [
      '实现页面、组件与交互，保证可访问性和性能。',
      '设计前端工程结构、状态边界与构建流程。',
      '与设计、后端一起排查体验和接口问题。',
    ],
    ['TypeScript', 'React', 'CSS 与响应式', '性能优化', '接口协作'],
    ['Web 功能', '组件库', '性能优化记录'],
    ['设计', '后端工程', '产品'],
    ['Web 前端', '跨端前端', '前端基础设施'],
    ['资深前端', '前端负责人', '全栈方向'],
  ),
  profile(
    'user-researcher',
    '用系统的研究方法理解用户行为，为产品和设计决策提供证据。',
    [
      '设计访谈、观察和问卷研究。',
      '提炼用户需求、心智模型与机会点。',
      '把研究结论转化为团队可讨论的决策依据。',
    ],
    ['访谈技巧', '研究设计', '定性分析', '问卷与实验', '研究表达'],
    ['研究报告', '用户画像', '机会点清单'],
    ['产品', '设计', '数据', '业务'],
    ['定性研究', '定量研究', '混合方法'],
    ['资深研究员', '研究负责人', '体验策略'],
  ),
];

export const MOCK_SALARY_OBSERVATIONS: SalaryObservation[] = [];

export const MOCK_DATASET_META: DatasetMeta = {
  datasetId: MOCK_DATASET_ID,
  label: 'Phase 1 Mock 示例数据',
  description:
    '用于验证四阶段工作流的示例职业目录与画像。所有内容均标注为 Mock，不代表真实职业研究结论；不含薪资数据。',
  dataStatus: 'mock',
  roleCount: MOCK_ROLES.length,
  profileCount: MOCK_PROFILES.length,
  sourceCount: MOCK_SOURCES.length,
  note: 'Phase 2 将用可核实来源替换；在此之前，任何事实性分析都必须显示 Mock/未核实状态。',
};
