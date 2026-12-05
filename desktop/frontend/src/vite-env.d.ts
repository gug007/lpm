/// <reference types="vite/client" />

declare module "monaco-editor/esm/vs/basic-languages/ruby/ruby.js" {
  export const language: import("monaco-editor").languages.IMonarchLanguage;
}

declare module "monaco-editor/esm/vs/base/common/uri.js" {
  export const URI: typeof import("monaco-editor").Uri;
  export type URI = import("monaco-editor").Uri;
}
