import { useWorkspace } from './workspace-context';
import { TaskInput } from './TaskInput';

const QUICK_TASKS: Record<string, string[]> = {
  explore: ['这个职业值得继续吗？', '它和另一个职业有什么不同？', '看看需要哪些技能'],
  compare: ['只看共同点', '只看差异', '我更适合哪个？', '进入决策'],
  decide: ['我更适合哪个？', '帮我整理决策条件', '进入准备'],
  prepare: ['这份清单够了吗？', '帮我准备下一步', '回到决策'],
};

export function AgentComposer({ onOpenContext }: { onOpenContext(): void }) {
  const { stage, workspace, previewTask, seedComposer } = useWorkspace();

  return (
    <section className="tl-agent-composer" aria-label="Agent 主入口">
      <div className="tl-agent-composer-head">
        <div>
          <p className="tl-kicker">AGENT · 主入口</p>
          <h2>你现在想做什么？</h2>
          <p>描述任务，或直接追问当前界面；A2UI 操作也会进入同一段任务上下文。</p>
        </div>
        <div className="tl-agent-composer-actions">
          <button type="button" className="tl-text-button" onClick={onOpenContext}>
            上下文与生成依据
          </button>
          <button
            type="button"
            className="tl-text-button"
            onClick={() => seedComposer(workspace?.activeTask.narrative ?? '')}
          >
            调整任务
          </button>
        </div>
      </div>

      <TaskInput variant="workspace" />

      <div className="tl-agent-quick-row" aria-label="快捷追问">
        {QUICK_TASKS[stage].map((task) => (
          <button key={task} type="button" className="tl-quick-chip" onClick={() => void previewTask(task)}>
            {task}
          </button>
        ))}
      </div>
    </section>
  );
}
