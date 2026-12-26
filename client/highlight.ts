export interface Segment {
  text: string;
  hit: boolean;
}

/** Splits a snippet at the search terms. Terms are normalized the way the server matches them. */
export function highlight(text: string, query: string): Segment[] {
  const terms = query.normalize("NFKC").toLowerCase().split(/\s+/).filter(Boolean);
  const key = text.toLowerCase();
  if (terms.length === 0 || key.length !== text.length) return [{ text, hit: false }];
  const segments: Segment[] = [];
  let position = 0;
  while (position < text.length) {
    let start = -1;
    let length = 0;
    for (const term of terms) {
      const index = key.indexOf(term, position);
      if (index < 0) continue;
      if (start < 0 || index < start || (index === start && term.length > length)) {
        start = index;
        length = term.length;
      }
    }
    if (start < 0) break;
    if (start > position) segments.push({ text: text.slice(position, start), hit: false });
    segments.push({ text: text.slice(start, start + length), hit: true });
    position = start + length;
  }
  if (position < text.length) segments.push({ text: text.slice(position), hit: false });
  return segments;
}
