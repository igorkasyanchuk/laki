// a small PDF made here: pdf.test.ts', and the demo world's (scripts/demo.ts: reports/totals.pdf)
// a PDF of that many pages, the same two lines of text on each, its offsets counted (a PDF's xref names each object's byte)
export function pdf(pages = 1) {
  const text = 'BT /F1 24 Tf 72 700 Td (Totals by region) Tj 0 -40 Td (Q4 is missing) Tj ET'
  const more = Array.from({ length: pages - 1 }, (_, i) => 6 + i) // the pages after the first
  const page = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>'
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${[3, ...more].map(n => `${n} 0 R`).join(' ')}] /Count ${pages} >>`, page, `<< /Length ${text.length} >>\nstream\n${text}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', ...more.map(() => page)]
  let out = '%PDF-1.4\n'
  const at: number[] = []
  objs.forEach((o, i) => (at.push(out.length), (out += `${i + 1} 0 obj\n${o}\nendobj\n`)))
  const xref = out.length
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map(n => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return out
}
