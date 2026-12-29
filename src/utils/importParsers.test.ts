import { describe, expect, it } from 'vitest';
import { parseBulkMcqQuestions, SAMPLE_MCQ_CSV_TEMPLATE } from './importParsers';

describe('Bulk Question Importer', () => {
  it('parses CSV with quoted Bangla + LaTeX math prompts accurately', () => {
    const res = parseBulkMcqQuestions(SAMPLE_MCQ_CSV_TEMPLATE, 'exam_demo');
    expect(res.errors).toEqual([]);
    expect(res.items).toHaveLength(2);
    expect(res.items[0].subject).toBe('Mathematics');
    expect(res.items[0].correctIndex).toBe(1);
    expect(res.items[1].subject).toBe('Bangla');
    expect(res.items[1].options[1]).toBe('হিত + ঐষী');
  });

  it('parses JSON array and reports validation errors cleanly', () => {
    const json = JSON.stringify([
      {
        subject: 'GK & BBS',
        topic: 'BBS Census',
        prompt: 'National Statistics Day is observed on?',
        options: ['20 Oct', '27 Feb', '15 Jun', '14 Dec'],
        correctIndex: 1,
        explanation: 'Statistics Act passed on 27 Feb 2013.',
      },
      {
        subject: 'English',
        prompt: '',
        options: ['a', 'b', 'c', 'd'],
        correctIndex: 0,
      },
    ]);
    const res = parseBulkMcqQuestions(json, 'exam_demo');
    expect(res.items).toHaveLength(1);
    expect(res.errors).toHaveLength(1);
  });
});
