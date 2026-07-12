import { describe, expect, it } from 'vitest';

import { parseMarkdown, sectionByHeading, serializeMarkdown, splitSections } from './markdown.js';

describe('parseMarkdown', () => {
  it('parses frontmatter and body', () => {
    const raw = `---\ntask_id: T-001\nstatus: active\n---\n\nWork on the parser.\n`;
    const parsed = parseMarkdown(raw);
    expect(parsed.frontmatter).toEqual({ task_id: 'T-001', status: 'active' });
    expect(parsed.body).toContain('Work on the parser.');
  });

  it('handles files without frontmatter', () => {
    const parsed = parseMarkdown('# Title\n\nHello.\n');
    expect(parsed.frontmatter).toEqual({});
    expect(parsed.sections[0]?.heading).toBe('Title');
  });
});

describe('splitSections', () => {
  it('splits by headings and keeps a preamble', () => {
    const sections = splitSections('intro text\n\n## Now\n- a\n\n## Later\n- b\n');
    expect(sections.map((s) => s.heading)).toEqual(['', 'Now', 'Later']);
    expect(sectionByHeading(sections, 'now')?.content).toContain('- a');
  });
});

describe('round-trip preservation', () => {
  it('preserves unknown body content byte-for-byte', () => {
    const body = [
      '# Backlog',
      '',
      'A stray paragraph the user wrote — must survive.',
      '',
      '## Now',
      '- [ ] T-001 (p1, ~30m) Ship it — with a note',
      'random non-task line',
      '',
      '<!-- a comment -->',
      '',
      '## Done',
      '',
    ].join('\n');
    const parsed = parseMarkdown(body);
    expect(serializeMarkdown(parsed.frontmatter, parsed.body)).toBe(body);
  });

  it('re-renders only frontmatter, keeping the body verbatim', () => {
    const raw = `---\nstatus: none\n---\nBody stays **exactly** as written.\n`;
    const parsed = parseMarkdown(raw);
    const output = serializeMarkdown({ ...parsed.frontmatter, status: 'active' }, parsed.body);
    expect(output).toContain('status: active');
    expect(output).toContain('Body stays **exactly** as written.');
  });
});
