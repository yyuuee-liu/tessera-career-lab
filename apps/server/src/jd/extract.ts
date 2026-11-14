import { z } from 'zod';
import type { JdExtractRequest, JdExtractResponse, JdExtractionFields } from '@tessera/protocol';
import { DeepSeekProvider, LLMError } from '../phase2/deepseek';
import { getDeepSeekConfig } from '../phase2/env';

const fieldsSchema = z.object({
  title: z.string().trim().min(1).max(160).nullable(),
  company: z.string().trim().max(160).nullable(),
  city: z.string().trim().max(80).nullable(),
  salaryText: z.string().trim().max(200).nullable(),
  education: z.string().trim().max(80).nullable(),
  experience: z.string().trim().max(80).nullable(),
  workMode: z.string().trim().max(80).nullable(),
  responsibilities: z.array(z.string().trim().min(1).max(500)).max(12),
  skills: z.array(z.string().trim().min(1).max(120)).max(30),
});

const resultSchema = z.object({ extraction: fieldsSchema });

const SYSTEM_PROMPT = `你是 JD 信息抽取器，不是职业顾问。
只从用户提供的 JD 原文抽取字段，不推断、不补全、不评分。
必须返回 JSON：
{"extraction":{"title":string|null,"company":string|null,"city":string|null,"salaryText":string|null,"education":string|null,"experience":string|null,"workMode":string|null,"responsibilities":string[],"skills":string[]}}
规则：
1. salaryText 只能保留原文中的薪资表达，禁止换算、估算或生成区间。
2. 没有明确出现的字段填 null，不得猜测。
3. responsibilities 和 skills 只列原文明确出现的内容。
4. 不要输出薪资、稳定性、发展潜力、匹配度等评分。
5. 不要输出解释或 Markdown。`;

const KNOWN_SKILLS = [
  'JavaScript', 'TypeScript', 'React', 'Vue', 'Node.js', 'Python', 'SQL', 'Java', 'Go',
  'Figma', 'Sketch', 'Axure', 'Photoshop', 'Illustrator', 'After Effects', 'C4D',
  'Unity', 'Unreal', 'Maya', 'Blender', 'Substance', 'Shader', 'DCC', '性能优化',
  'AI', 'AIGC', 'LLM', '大模型', '数据分析', '用户研究', '交互设计', '视觉设计',
  '产品设计', '项目管理', '游戏策划', '关卡设计', '系统设计', '技术美术', '跨团队沟通',
];

function firstLine(text: string): string | null {
  const line = text
    .split(/\r?\n/)
    .map((entry) => entry.replace(/^#+\s*/, '').trim())
    .find((entry) => entry.length >= 2 && entry.length <= 160);
  return line ?? null;
}

function matchFirst(text: string, patterns: RegExp[]): string | null {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) return match[0].trim();
  }
  return null;
}

function extractList(text: string, sectionWords: string[]): string[] {
  const lines = text.split(/\r?\n/).map((line) => line.trim());
  const start = lines.findIndex((line) => sectionWords.some((word) => line.includes(word)));
  const scoped = start >= 0 ? lines.slice(start, start + 14) : lines;
  return scoped
    .filter((line) => /^([-*•·]|\d+[.、)]|\([一二三四五六七八九十\d]+\))/.test(line))
    .map((line) => line.replace(/^([-*•·]|\d+[.、)]|\([一二三四五六七八九十\d]+\))\s*/, '').trim())
    .filter((line) => line.length >= 3 && line.length <= 220)
    .slice(0, 12);
}

function mockExtraction(text: string): JdExtractionFields {
  const city = matchFirst(text, [
    /(北京|上海|深圳|广州|杭州|成都|武汉|南京|苏州|西安|厦门|长沙|重庆|青岛|合肥|天津|郑州|珠海|东莞|远程)/,
  ]);
  const education = matchFirst(text, [/(博士|硕士|本科|大专|专科|高中|中专|学历不限)/]);
  const experience = matchFirst(text, [
    /\d+\s*[-~至]\s*\d+\s*年(?:以上)?(?:工作经验|经验)?/,
    /\d+\s*年以上(?:工作)?经验/,
    /应届(?:毕业生)?/,
    /经验不限/,
  ]);
  const salaryText = matchFirst(text, [
    /\d{1,3}(?:\.\d+)?\s*[kK千]\s*[-~至]\s*\d{1,3}(?:\.\d+)?\s*[kK千](?:\s*[·x×*]\s*\d{1,2}\s*薪)?/,
    /\d{1,2}(?:\.\d+)?\s*[-~至]\s*\d{1,2}(?:\.\d+)?\s*万(?:\s*[\/每]?\s*月)?/,
    /\d{2,3}\s*[kK]\s*[-~至]\s*\d{2,3}\s*[kK]/,
  ]);
  const workMode = matchFirst(text, [/(远程办公|远程|混合办公|混合|线下办公|坐班|弹性工作)/]);
  const company = matchFirst(text, [/(?:公司|企业|雇主)[:：]\s*([^\n，,。]{2,80})/]);
  const responsibilities = extractList(text, ['岗位职责', '工作职责', '职责描述', '你将负责', '工作内容']);
  const skills = KNOWN_SKILLS.filter((skill) => new RegExp(skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(text)).slice(0, 20);
  return {
    title: firstLine(text),
    company: company ? company.replace(/^(公司|企业|雇主)[:：]\s*/, '') : null,
    city,
    salaryText,
    education,
    experience,
    workMode,
    responsibilities,
    skills,
  };
}

function normalizeFields(input: unknown): JdExtractionFields {
  const parsed = fieldsSchema.parse(input);
  return {
    ...parsed,
    responsibilities: [...new Set(parsed.responsibilities)].slice(0, 12),
    skills: [...new Set(parsed.skills)].slice(0, 30),
  };
}

function warningsFor(fields: JdExtractionFields): string[] {
  const warnings: string[] = [];
  if (!fields.title) warnings.push('未识别岗位名称，请手动补充');
  if (!fields.skills.length) warnings.push('未识别技能条目，请手动补充');
  if (!fields.responsibilities.length) warnings.push('未识别职责条目，请手动补充');
  if (!fields.salaryText) warnings.push('未识别薪资原文；不会自动生成薪资');
  return warnings;
}

export async function extractJd(input: JdExtractRequest): Promise<JdExtractResponse> {
  const started = Date.now();
  const text = input.text.trim();
  if (text.length < 30) throw new LLMError('INVALID_JSON', 'JD 文本过短，至少需要 30 个字符。', { retryable: false });
  if (text.length > 20000) throw new LLMError('INVALID_JSON', 'JD 文本超过 20,000 字符，请拆分后再导入。', { retryable: false });

  if (input.mode === 'mock') {
    const extraction = normalizeFields(mockExtraction(text));
    return {
      ok: true,
      mode: 'mock',
      extraction,
      meta: {
        model: 'mock-jd-extractor',
        latencyMs: Date.now() - started,
        usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
        extractionOnly: true,
        validationWarnings: warningsFor(extraction),
      },
    };
  }

  const config = getDeepSeekConfig();
  if (!config.configured) {
    throw new LLMError('LIVE_NOT_CONFIGURED', 'Live 抽取需要服务端 API Key；可切换 Mock 抽取。', { retryable: false });
  }
  const provider = new DeepSeekProvider(config);
  const result = await provider.complete({
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: `请抽取以下 JD（只返回 JSON）：\n\n${text.slice(0, 14000)}` },
    ],
  });
  let json: unknown;
  try {
    json = JSON.parse(result.content);
  } catch {
    throw new LLMError('INVALID_JSON', '模型没有返回有效 JSON，请重试或使用 Mock 抽取。', { retryable: true });
  }
  const parsed = resultSchema.safeParse(json);
  if (!parsed.success) {
    throw new LLMError('INVALID_JSON', `抽取字段校验失败：${parsed.error.issues[0]?.message ?? '未知字段错误'}`, { retryable: true });
  }
  const extraction = normalizeFields(parsed.data.extraction);
  return {
    ok: true,
    mode: 'live',
    extraction,
    meta: {
      model: result.model,
      latencyMs: result.latencyMs,
      usage: result.usage,
      extractionOnly: true,
      validationWarnings: warningsFor(extraction),
    },
  };
}
