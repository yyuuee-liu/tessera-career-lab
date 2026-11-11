/**
 * Serial action queue for a single browser session.
 *
 * It keeps domain actions in the order the user issued them. A failed action
 * does not poison the queue: the next task still runs, and the caller sees the
 * original rejection.
 */
export class ActionQueue {
  private tail: Promise<void> = Promise.resolve();
  private pendingCount = 0;

  get pending(): number {
    return this.pendingCount;
  }

  enqueue<T>(task: () => Promise<T>): Promise<T> {
    this.pendingCount += 1;
    const run = this.tail.then(task, task);
    this.tail = run.then(
      () => {
        this.pendingCount -= 1;
      },
      () => {
        this.pendingCount -= 1;
      },
    );
    return run;
  }
}
