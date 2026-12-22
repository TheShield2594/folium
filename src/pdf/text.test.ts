import { describe, expect, it } from 'vitest';
import { joinLines, weave } from './text';

const piece = (text: string, x: number, y: number, width = text.length * 5) => ({ text, x, y, width, height: 10 });

describe('printed text', () => {
  it('joins the pieces of a line and keeps columns apart', () => {
    const lines = joinLines([piece('City', 300, 40), piece('address', 60, 40.4), piece('Street', 27, 40), piece('Owner', 27, 20)]);
    expect(lines.map((l) => l.text)).toEqual(['Owner', 'Street address', 'City']);
    expect(lines[1]).toMatchObject({ x: 27, width: 68 });
  });

  it('puts text before the field it leads to, and keeps the fields in order', () => {
    const field = (id: string, x: number, y: number) => ({ id, x, y, width: 80, height: 14 });
    const order = weave(
      [piece('Name', 20, 0), piece('Date', 120, 0), piece('Yes', 20, 42), piece('No', 140, 42), piece('Footer', 20, 90)],
      [field('name', 20, 12), field('date', 120, 12), field('yes', 50, 40), field('no', 160, 40)],
    ).map((x) => ('line' in x ? x.line.text : x.field.id));
    expect(order).toEqual(['Name', 'Date', 'name', 'date', 'Yes', 'yes', 'No', 'no', 'Footer']);
  });
});
