import type { StageId, WorkspaceState } from '@tessera/protocol';
import type { UserProfile } from '@tessera/user-profile';
import type {
  ClarificationQuestion,
  UserUnderstanding,
} from '@tessera/user-understanding';

function confirmedUnderstanding(understanding: UserUnderstanding, dimension: string): boolean {
  return understanding.items.some((item) => item.status === 'confirmed' && item.dimension === dimension);
}

function isAmbiguousTask(task: string): boolean {
  return /转行|转岗|方向|不知道|适合|该选|纠结|换赛道|不确定/.test(task);
}

export function clarificationKey(taskId: string, _stage: StageId): string {
  // One clarification round per task; navigating between stages must not
  // trigger the same questionnaire again.
  return taskId;
}

export function buildClarifyQuestions(input: {
  task: string;
  stage: StageId;
  profile: UserProfile;
  understanding: UserUnderstanding;
  workspace: WorkspaceState;
}): ClarificationQuestion[] {
  const { task, stage, profile, understanding, workspace } = input;
  const ambiguous = isAmbiguousTask(task);
  if (!ambiguous) return [];

  const hasGoal =
    Boolean(workspace.targetRoleId) ||
    profile.goals.directions.length > 0 ||
    profile.goals.uncertain ||
    confirmedUnderstanding(understanding, 'goals');
  const hasPriority =
    Boolean(workspace.preferences.incomeImportance) ||
    Boolean(workspace.preferences.contentFocus) ||
    workspace.constraints.mustHave.length > 0 ||
    Boolean(profile.preferences.incomeImportance) ||
    Boolean(profile.preferences.workStyle) ||
    confirmedUnderstanding(understanding, 'decisionCriteria') ||
    confirmedUnderstanding(understanding, 'values');

  const questions: ClarificationQuestion[] = [];
  if (ambiguous && !hasGoal) {
    questions.push({
      id: 'goal-direction',
      dimension: 'goals',
      prompt: '你这次更想探索哪个方向？',
      type: 'single',
      options: [
        { value: 'keep', label: '继续当前方向' },
        { value: 'ai-pm', label: '转向 AI 产品经理' },
        { value: 'unsure', label: '还不确定，先看不同方向' },
        { value: 'other', label: '其他方向' },
      ],
      why: '目标方向会改变推荐职业、能力差距和比较维度。',
      impact: '会影响 Explore 的候选、Compare 的重点和 Decide 的条件。',
    });
  }

  if ((ambiguous || stage === 'decide') && !hasPriority) {
    questions.push({
      id: 'decision-priority',
      dimension: 'decisionCriteria',
      prompt: '做取舍时，你最看重哪些因素？',
      type: 'multi',
      options: [
        { value: 'content', label: '工作内容' },
        { value: 'income', label: '收入' },
        { value: 'stability', label: '稳定性' },
        { value: 'growth', label: '成长空间' },
        { value: 'location', label: '地点/生活方式' },
      ],
      why: '不同权重会让同一个职业得出不同取舍。',
      impact: '会影响 Decide 的条件表与结论，但不会替你决定。',
    });
  }

  if (stage === 'prepare' && /时间|多久|几个月|每天|投入/.test(task) && !profile.preferences.learningInvestment) {
    questions.push({
      id: 'time-budget',
      dimension: 'constraints',
      prompt: '你每周大概能投入多少小时准备？',
      type: 'slider',
      min: 1,
      max: 30,
      step: 1,
      why: '可投入时间决定计划是“先补关键缺口”还是“完整转型”。',
      impact: '会影响 Prepare 的任务数量与时间窗口。',
    });
  }

  return questions.slice(0, 2);
}
