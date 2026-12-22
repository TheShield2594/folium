/**
 * Turn a PDF into what a scanner makes: each page one picture, with no text or fields.
 * For the demo's scanned form. Needs a browser; elsewhere (unit tests) the PDF comes back as it is.
 */
export async function asScan(bytes: Uint8Array): Promise<Uint8Array> {
  if (typeof OffscreenCanvas === 'undefined') return bytes;
  const [{ PDFDocument }, { loadPdf, forgetPdf, renderPage }] = await Promise.all([import('pdf-lib'), import('./render')]);
  const key = `scan-${crypto.randomUUID()}`;
  const from = await loadPdf(key, async () => bytes);
  const out = await PDFDocument.create();
  for (let n = 1; n <= from.numPages; n++) {
    const canvas = document.createElement('canvas');
    const { width, height } = await renderPage(from, n, canvas, 1224);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
    if (!blob) throw new Error('Could not draw the scanned form');
    out.addPage([width, height]).drawImage(await out.embedPng(await blob.arrayBuffer()), { x: 0, y: 0, width, height });
  }
  forgetPdf(key);
  return out.save();
}
