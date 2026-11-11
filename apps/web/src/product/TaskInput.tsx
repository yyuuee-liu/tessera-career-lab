import { useState, type FormEvent } from 'react';
import { useWorkspace } from './workspace-context';

const EXAMPLES = [
  '比较技术美术和游戏策划',
  '了解 AI 美术模型评测',
  '帮我准备技术美术面试',
  '我该更看重创作内容还是收入？',
];

export function TaskInput({
  variant = 'hero',
  autoFocus = false,
}: {
  variant?: 'hero' | 'compact';
  autoFocus?: boolean;
}) {
  const { runIntent } = useWorkspace();
  const [value, setValue] = useState('');
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    const text = value.trim();
    if (!text) return;
    setPending(true);
    try {
      await runIntent(text);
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
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder={
            variant === 'hero'
              ? '描述你想了解、比较、决定或准备的事情…'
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
    </form>
  );
}
