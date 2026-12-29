import { describe, expect, it } from 'vitest';
import {
  parseHtmlGuide,
  parseHtmlMcqMock,
  parseHtmlWrittenMock,
  SAMPLE_GUIDE_HTML_TEMPLATE,
  SAMPLE_MCQ_HTML_TEMPLATE,
  SAMPLE_WRITTEN_HTML_TEMPLATE,
} from './htmlImporters';

describe('HTML Importers — MCQ Mock Test HTML', () => {
  it('parses mocktest-style JS `const QUESTIONS = [...]` HTML with Bangla + KaTeX math', () => {
    const res = parseHtmlMcqMock(SAMPLE_MCQ_HTML_TEMPLATE, 'exam-mcq-html');
    expect(res.sourceFormat).toBe('js-questions-array');
    expect(res.title).toContain('BBS SA/JSA Screening Model Test');
    expect(res.durationMin).toBe(60);
    expect(res.negativeMark).toBe(0.25);
    expect(res.questions).toHaveLength(4);
    expect(res.counts).toEqual({ Bangla: 1, English: 1, Mathematics: 1, 'GK & BBS': 1 });
    expect(res.questions[2].prompt).toContain('$x + \\frac{1}{x} = 4$');
    expect(res.questions[0].correctIndex).toBe(1);
  });

  it('parses semantic HTML `.question-card[data-answer]` blocks cleanly', () => {
    const html = `
      <h1>Quick GK Drill</h1>
      <div class="question-card" data-subject="GK & BBS" data-topic="HIES 2022" data-answer="B">
        <p class="question-text">Highest poverty division in HIES 2022?</p>
        <ul><li>Rangpur</li><li>Barishal</li><li>Khulna</li><li>Sylhet</li></ul>
        <div class="explanation">Barishal Division recorded the highest headcount poverty rate.</div>
      </div>
    `;
    const res = parseHtmlMcqMock(html, 'exam-sem');
    expect(res.sourceFormat).toBe('semantic-html');
    expect(res.questions).toHaveLength(1);
    expect(res.questions[0].correctIndex).toBe(1);
    expect(res.questions[0].subject).toBe('GK & BBS');
  });
});

describe('HTML Importers — Written Mock Test HTML', () => {
  it('parses `<section>` + `.avoid-break` + `<textarea>` + `.model-answer` Written HTML', () => {
    const res = parseHtmlWrittenMock(SAMPLE_WRITTEN_HTML_TEMPLATE, 'exam-written-html');
    expect(res.durationMin).toBe(90);
    expect(res.questions).toHaveLength(2);
    expect(res.rubricsFound).toBe(2);
    expect(res.questions[0].subject).toBe('Bangla');
    expect(res.questions[0].subItems).toEqual(['(ক) নিরাময়', '(খ) গায়ক']);
    expect(res.questions[0].marks).toBe(2);
    expect(res.questions[1].subject).toBe('Mathematics');
    expect(res.questions[1].marks).toBe(4);
    expect(res.questions[1].modelAnswer).toContain('(x-1)(x-2)(x-3)');
  });
});

describe('HTML Importers — Diagnostic & Study Guide HTML', () => {
  it('extracts title, summary, sections, checklist tasks, and strips scripts cleanly', () => {
    const res = parseHtmlGuide(SAMPLE_GUIDE_HTML_TEMPLATE);
    expect(res.title).toContain('High-Yield Grammar');
    expect(res.guideCategory).toBe('diagnostic');
    expect(res.sectionHeadings).toHaveLength(2);
    expect(res.checklistItems).toHaveLength(3);
    expect(res.checklistItems[0].text).toContain('সন্ধি ও সমাস');
    expect(res.sanitizedHtml).not.toContain('<script');
  });
});
