// a small PDF made here: pdf.test.ts', and the demo world's (scripts/demo.ts: reports/totals.pdf)
// a one-page PDF with two lines of text, its offsets counted (a PDF's xref names each object's byte)
export function pdf() {
  const text = 'BT /F1 24 Tf 72 700 Td (Totals by region) Tj 0 -40 Td (Q4 is missing) Tj ET'
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>', `<< /Length ${text.length} >>\nstream\n${text}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
  let out = '%PDF-1.4\n'
  const at: number[] = []
  objs.forEach((o, i) => (at.push(out.length), (out += `${i + 1} 0 obj\n${o}\nendobj\n`)))
  const xref = out.length
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map(n => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return out
}
