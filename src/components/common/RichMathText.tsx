import React, { useMemo } from 'react';
import katex from 'katex';

interface RichMathTextProps {
  text: string;
  className?: string;
  block?: boolean;
}

type Segment =
  | { type: 'text'; value: string }
  | { type: 'inline-math'; value: string }
  | { type: 'display-math'; value: string };

/**
 * Splits UTF-8 Bangla + English prose mixed with KaTeX delimiters:
 * $$...$$, \[...\], $...$, \(...\)
 * Preserves literal currency values like "$3,020" or "US$ 501.07B" by requiring valid math boundaries.
 */
export function tokenizeMathText(input: string): Segment[] {
  if (!input) return [];
  const segments: Segment[] = [];
  // Matches $$...$$, \[...\], \(...\), or $...$ (where $...$ does not start with a space/digit-comma currency)
  const regex = /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$(?!\s)(?:\\.|[^$\\])+?(?<!\s)\$)/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    const token = match[0];
    const start = match.index;

    // Guard against currency pairs like "$3,020 ... $2,866"
    if (token.startsWith('$') && !token.startsWith('$$')) {
      const inner = token.slice(1, -1);
      if (/^\d[\d,.]*\s+[a-zA-Z(]/.test(inner) || inner.includes('\n')) {
        continue;
      }
    }

    if (start > lastIndex) {
      segments.push({ type: 'text', value: input.slice(lastIndex, start) });
    }

    if (token.startsWith('$$') && token.endsWith('$$')) {
      segments.push({ type: 'display-math', value: token.slice(2, -2).trim() });
    } else if (token.startsWith('\\[') && token.endsWith('\\]')) {
      segments.push({ type: 'display-math', value: token.slice(2, -2).trim() });
    } else if (token.startsWith('\\(') && token.endsWith('\\)')) {
      segments.push({ type: 'inline-math', value: token.slice(2, -2).trim() });
    } else {
      segments.push({ type: 'inline-math', value: token.slice(1, -1).trim() });
    }

    lastIndex = start + token.length;
  }

  if (lastIndex < input.length) {
    segments.push({ type: 'text', value: input.slice(lastIndex) });
  }

  return segments;
}

function renderFormattedText(text: string): React.ReactNode[] {
  // Lightweight inline bold (**text**) and italic (*text*) support for Bangla + English strings
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const RichMathText: React.FC<RichMathTextProps> = ({ text, className = '', block = false }) => {
  const segments = useMemo(() => tokenizeMathText(text), [text]);

  const Wrapper = block ? 'div' : 'span';

  return (
    <Wrapper className={`font-bengali leading-relaxed ${className}`}>
      {segments.map((seg, idx) => {
        if (seg.type === 'text') {
          return <React.Fragment key={idx}>{renderFormattedText(seg.value)}</React.Fragment>;
        }
        try {
          const html = katex.renderToString(seg.value, {
            displayMode: seg.type === 'display-math',
            throwOnError: false,
            strict: false,
          });
          return (
            <span
              key={idx}
              className={seg.type === 'display-math' ? 'block my-2 overflow-x-auto' : 'inline-block align-baseline'}
              dangerouslySetInnerHTML={{ __html: html }}
            />
          );
        } catch {
          return (
            <code key={idx} className="px-1 py-0.5 rounded bg-slate-100 font-mono text-xs text-slate-700">
              {seg.value}
            </code>
          );
        }
      })}
    </Wrapper>
  );
};
