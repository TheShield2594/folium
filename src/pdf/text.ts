/** A run of a page's printed text, in page points from the top left. */
export interface TextLine {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

type Box = { x: number; y: number; width: number; height: number };

/** Whether two boxes sit on the same printed row (their middles fall within each other). */
const sameRow = (a: Box, b: Box) => Math.abs(a.y + a.height / 2 - (b.y + b.height / 2)) < Math.min(a.height, b.height) / 2;

/** Join the pieces a PDF splits its text into, so a line is read as a line and columns stay apart. */
export function joinLines(pieces: TextLine[]): TextLine[] {
  const rows: TextLine[][] = [];
  for (const p of [...pieces].sort((a, b) => a.y + a.height / 2 - (b.y + b.height / 2))) {
    const row = rows.at(-1);
    if (row && sameRow(row[0], p)) row.push(p);
    else rows.push([p]);
  }
  return rows.flatMap((row) => {
    const out: TextLine[] = [];
    for (const p of row.sort((a, b) => a.x - b.x)) {
      const last = out.at(-1);
      const gap = last ? p.x - (last.x + last.width) : Infinity;
      if (!last || gap > last.height * 1.2) {
        out.push({ ...p });
        continue;
      }
      const space = gap > last.height * 0.15 && !/\s$/.test(last.text) && !/^\s/.test(p.text) ? ' ' : '';
      const bottom = Math.max(last.y + last.height, p.y + p.height);
      last.text += space + p.text;
      last.width = p.x + p.width - last.x;
      last.y = Math.min(last.y, p.y);
      last.height = bottom - last.y;
    }
    return out;
  });
}

/**
 * Put each line of text before the first field it leads to: the fields above it, or to its
 * left on the same row, come first. `fields` keep their order.
 */
export function weave<F extends Box>(lines: TextLine[], fields: F[]): ({ line: TextLine } | { field: F })[] {
  const out: ({ line: TextLine } | { field: F })[] = [];
  let i = 0;
  for (const field of fields) {
    while (i < lines.length) {
      const line = lines[i];
      const middle = line.y + line.height / 2;
      const beside = middle >= field.y && middle <= field.y + field.height;
      if (!(middle < field.y || (beside && line.x < field.x))) break;
      out.push({ line });
      i++;
    }
    out.push({ field });
  }
  return [...out, ...lines.slice(i).map((line) => ({ line }))];
}
