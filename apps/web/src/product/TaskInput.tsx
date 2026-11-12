import { useEffect, useRef, useState, type FormEvent } from 'react';
import { getRole } from '@tessera/career-data';
import { useWorkspace } from './workspace-context';

const EXAMPLES = [
  '比较技术美术和游戏策划',
  '了解 AI 美术模型评测',
  '帮我准备技术美术面试',
  '我该更看重创作内容还是收入？',
];

const STAGE_LABELS: Record<string, string> = {
  explore: '探索',
  compare: '比较',
  decide: '决策',
  prepare: '准备',
};

function IntentPreview() {
  const { pendingIntent, confirmPendingIntent, dismissPendingIntent } = useWorkspace();
  if (!pendingIntent) return null;
  const { intent } = pendingIntent;
  const roleNames = (intent.roleIds ?? [])
    .map((roleId) => getRole(roleId)?.displayName ?? roleId)
    .slice(0, 4);
  const isClarify = intent.kind === 'clarify';

  return (
    <div className="tl-intent-preview" aria-live="polite">
      <div className="tl-intent-preview-main">
        <span className="tl-intent-kicker">意图预览</span>
        <strong>
          {isClarify ? '还需要一点信息' : `将进入 ${STAGE_LABELS[intent.stage] ?? intent.stage}`}
          {roleNames.length > 0 ? ` · ${roleNames.join(' / ')}` : ''}
        </strong>
        <p>
          {isClarify
            ? intent.clarification ?? '换一种说法，告诉我你想了解什么。'
            : intent.narrative}
        </p>
        <span className="tl-intent-confidence">
          {intent.confidence === 'high' ? '理解较明确' : '低置信度，可调整后开始'}
        </span>
      </div>
      <div className="tl-intent-actions">
        <button type="button" className="tl-button tl-button--quiet" onClick={dismissPendingIntent}>
          {isClarify ? '重新描述' : '取消'}
        </button>
        {!isClarify ? (
          <button type="button" className="tl-button tl-button--dark" onClick={confirmPendingIntent}>
            开始
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function TaskInput({
  variant = 'hero',
  autoFocus = false,
}: {
  variant?: 'hero' | 'workspace' | 'compact';
  autoFocus?: boolean;
}) {
  const { previewTask, composerSeed } = useWorkspace();
  const [value, setValue] = useState('');
  const [pending, setPending] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!composerSeed) return;
    setValue(composerSeed.text);
    inputRef.current?.focus();
  }, [composerSeed]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    const text = value.trim();
    if (!text) return;
    setPending(true);
    try {
      await previewTask(text);
      setValue('');
    } finally {
      setPending(false);
    }
  }

  return (
    <form className={`tl-task-input tl-task-input--${variant}`} onSubmit={submit}>
      <div className="tl-task-input-box">
        <span className="tl-task-input-spark" aria-hidden="true">
          ✳
        </span>
        <input
          ref={inputRef}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder={
            variant === 'hero'
              ? '描述你想了解、比较、决定或准备的事情…'
              : variant === 'workspace'
                ? '告诉 Tessera 你想做什么，例如：只看共同点、我更适合哪个…'
                : '告诉 Agent 下一步想做什么…'
          }
          aria-label="描述你的职业任务"
          autoFocus={autoFocus}
        />
        <button type="submit" className="tl-task-submit" disabled={pending || !value.trim()}>
          {pending ? '理解中…' : variant === 'hero' ? '开始' : '发送'}
        </button>
      </div>
      {variant === 'hero' ? (
        <div className="tl-example-row">
          <span>试试</span>
          {EXAMPLES.map((example) => (
            <button
              key={example}
              type="button"
              className="tl-example-chip"
              onClick={() => setValue(example)}
            >
              {example}
            </button>
          ))}
        </div>
      ) : null}
      <IntentPreview />
    </form>
  );
}
