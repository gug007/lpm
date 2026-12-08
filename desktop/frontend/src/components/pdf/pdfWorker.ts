// The polyfills come first: the worker has globals of its own.
import "./pdfPolyfills";
import "pdfjs-dist/legacy/build/pdf.worker.min.mjs";
