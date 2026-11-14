import { describe, expect, it } from 'vitest';
import { extractJd } from '../src/jd/extract';

const JD = `AI 产品经理
公司：示例科技
深圳
薪资：25k-40k·14薪
岗位职责：
- 负责 AI 产品规划与落地
- 与算法和设计团队协作
任职要求：本科，3-5年经验，熟悉 Figma、SQL、大模型`;

describe('JD extraction', () => {
  it('extracts only fields present in the JD and keeps salary source text', async () => {
    const result = await extractJd({ text: JD, mode: 'mock' });
    expect(result.ok).toBe(true);
    expect(result.extraction.title).toContain('AI 产品经理');
    expect(result.extraction.city).toBe('深圳');
    expect(result.extraction.salaryText).toBe('25k-40k·14薪');
    expect(result.extraction.education).toBe('本科');
    expect(result.extraction.experience).toContain('3-5年');
    expect(result.extraction.responsibilities.length).toBeGreaterThan(0);
    expect(result.extraction.skills).toEqual(expect.arrayContaining(['Figma', 'SQL', '大模型']));
    expect(result.meta.extractionOnly).toBe(true);
    expect(result).not.toHaveProperty('score');
    expect(result).not.toHaveProperty('salaryEstimate');
  });

  it('does not invent salary when the JD has none', async () => {
    const result = await extractJd({ text: '产品经理\n工作地点：上海\n岗位职责：\n- 负责需求分析与跨团队协作\n任职要求：本科，3年以上产品经验', mode: 'mock' });
    expect(result.extraction.salaryText).toBeNull();
    expect(result.meta.validationWarnings).toContain('未识别薪资原文；不会自动生成薪资');
  });

  it('rejects a JD that is too short', async () => {
    await expect(extractJd({ text: '太短', mode: 'mock' })).rejects.toThrow(/至少需要/);
  });
});
