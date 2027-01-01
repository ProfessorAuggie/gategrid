// Optional PDF.js modules are served on demand, outside the offline app shell.
module.exports = {
  'reader/pdf.min.mjs': require.resolve('pdfjs-dist/legacy/build/pdf.min.mjs'),
  'reader/pdf.worker.min.mjs': require.resolve('pdfjs-dist/legacy/build/pdf.worker.min.mjs'),
  'reader/LICENSE.txt': require.resolve('pdfjs-dist/LICENSE')
}
