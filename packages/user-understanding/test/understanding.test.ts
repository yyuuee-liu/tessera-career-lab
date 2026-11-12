import { describe, expect, it } from 'vitest';
import {
  addOrMergeSuggestion,
  addUserItem,
  confirmItem,
  createEmptyUnderstanding,
  deleteItem,
  effectiveUnderstandingItems,
  mergeItems,
  rejectItem,
  updateItem,
} from '../src';

describe('UserUnderstanding', () => {
  it('keeps AI suggestions as hypotheses and merges duplicates', () => {
    let state = createEmptyUnderstanding();
    const first = addOrMergeSuggestion(
      state,
      { dimension: 'values', statement: '可能更重视创作空间', impact: 'high' },
      ['turn-1'],
    );
    expect(first.item.status).toBe('hypothesis');
    state = first.understanding;
    const second = addOrMergeSuggestion(
      state,
      { dimension: 'values', statement: '可能更重视创作空间！', impact: 'high' },
      ['turn-2'],
    );
    expect(second.added).toBe(false);
    expect(second.understanding.items).toHaveLength(1);
    expect(second.item.sourceRefs).toEqual(['turn-1', 'turn-2']);
  });

  it('confirming a new preference rejects older hypotheses in the same dimension', () => {
    let state = createEmptyUnderstanding();
    const oldGoal = addOrMergeSuggestion(state, { dimension: 'goals', statement: '更偏向 UX 设计', impact: 'high' }, ['m1']);
    state = oldGoal.understanding;
    const newGoal = addUserItem(state, { dimension: 'goals', statement: '希望转 AI 产品经理' });
    state = newGoal.understanding;
    state = confirmItem(state, newGoal.item.id);
    expect(state.items.find((item) => item.id === oldGoal.item.id)?.status).toBe('rejected');
    expect(state.items.find((item) => item.id === newGoal.item.id)?.status).toBe('confirmed');
    expect(effectiveUnderstandingItems(state).some((item) => item.statement.includes('UX'))).toBe(false);
  });

  it('rejects, edits, deletes and merges explicitly', () => {
    let state = createEmptyUnderstanding();
    const a = addUserItem(state, { dimension: 'skills', statement: 'Figma' }); state = a.understanding;
    const b = addUserItem(state, { dimension: 'skills', statement: 'Figma 熟练' }); state = b.understanding;
    state = mergeItems(state, b.item.id, a.item.id);
    expect(state.items).toHaveLength(1);
    state = updateItem(state, a.item.id, { statement: 'Figma / Illustrator' });
    expect(state.items[0].statement).toContain('Illustrator');
    state = rejectItem(state, a.item.id);
    expect(effectiveUnderstandingItems(state)).toHaveLength(0);
    state = deleteItem(state, a.item.id);
    expect(state.items).toHaveLength(0);
  });
});
