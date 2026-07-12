import matter from 'gray-matter';

import type { Section } from '../core/types.js';

export interface ParsedMarkdown {
  frontmatter: Record<string, unknown>;
  body: string;
  sections: Section[];
}

const HEADING_RE = /^(#{1,6})\s+(.*)$/;

export function parseMarkdown(raw: string): ParsedMarkdown {
  const { data, content } = matter(raw);
  return {
    frontmatter: data as Record<string, unknown>,
    body: content,
    sections: splitSections(content),
  };
}

/**
 * Split a markdown body into heading-delimited sections. Content before the
 * first heading becomes a preamble section with an empty heading.
 */
export function splitSections(body: string): Section[] {
  const lines = body.split('\n');
  const sections: Section[] = [];
  let current: Section = { heading: '', level: 0, content: '', startLine: 0 };
  const contentLines: string[] = [];

  const flush = () => {
    current.content = contentLines.join('\n');
    if (current.heading !== '' || current.content.trim() !== '') sections.push(current);
    contentLines.length = 0;
  };

  lines.forEach((line, index) => {
    const match = HEADING_RE.exec(line);
    if (match) {
      flush();
      current = {
        heading: match[2]!.trim(),
        level: match[1]!.length,
        content: '',
        startLine: index,
      };
    } else {
      contentLines.push(line);
    }
  });
  flush();

  return sections;
}

/**
 * Serialize frontmatter + body back to a raw markdown string. Round-trip
 * guarantee: bodies are emitted verbatim; only frontmatter is re-rendered.
 * Files without frontmatter stay without frontmatter.
 */
export function serializeMarkdown(frontmatter: Record<string, unknown>, body: string): string {
  if (Object.keys(frontmatter).length === 0) return body;
  return matter.stringify(body, frontmatter);
}

/** Find a section by heading (case-insensitive), e.g. sectionByHeading(sections, 'Now'). */
export function sectionByHeading(sections: Section[], heading: string): Section | undefined {
  const needle = heading.toLowerCase();
  return sections.find((s) => s.heading.toLowerCase() === needle);
}
