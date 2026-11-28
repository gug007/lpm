import type * as monacoNs from "monaco-editor";

type Grammar = monacoNs.languages.IMonarchLanguage;

// Monaco's Ruby grammar pops a block at every `end` but never sees some blocks
// open, like `x = if ready … end`. At the top level that pop finds an empty
// stack: the tokenizer throws "ruby: trying to pop an empty stack" and the line
// goes uncoloured. Pop only inside a block; drop this once Monaco does.
function popInsideBlock(action: unknown): unknown {
  if (Array.isArray(action)) return action.map(popInsideBlock);
  const cases = (action as { cases?: Record<string, unknown> } | null)?.cases;
  if (!cases?.end) return action;
  return { ...(action as object), cases: { ...cases, end: { cases: { $S2: cases.end, "@default": "keyword" } } } };
}

export function balanceRubyEnds(grammar: Grammar): Grammar {
  const root = popInsideBlock(grammar.tokenizer.root) as Grammar["tokenizer"][string];
  return { ...grammar, tokenizer: { ...grammar.tokenizer, root } };
}

export function registerRubyGrammar(monaco: typeof monacoNs): void {
  monaco.languages.registerTokensProviderFactory("ruby", {
    create: async () => balanceRubyEnds((await import("monaco-editor/esm/vs/basic-languages/ruby/ruby.js")).language),
  });
}
