import YAML from "yaml";

type Doc = ReturnType<typeof YAML.parseDocument>;

// Values the file already breaks over lines: written unwrapped, each would be
// joined into one.
function wraps(source: string): boolean {
  let found = false;
  const spansLines = (node: YAML.Node) =>
    !!node.range && source.slice(node.range[0], node.range[1]).includes("\n");
  YAML.visit(YAML.parseDocument(source), {
    Collection: (_, node) => {
      if (node.flow && spansLines(node)) found = true;
      return found ? YAML.visit.BREAK : undefined;
    },
    Scalar: (_, node) => {
      if (node.type !== YAML.Scalar.BLOCK_LITERAL && spansLines(node)) found = true;
      return found ? YAML.visit.BREAK : undefined;
    },
  });
  return found;
}

/** A document's text, laid out the way the `source` it was read from is: an
 *  edit to one entry shouldn't rewrite the lines of the others. What came into
 *  it from the text `also` keeps the layout it had there. */
export function yamlText(doc: Doc, source: string, also = ""): string {
  const style = `${source}\n${also}`;
  return doc.toString({
    lineWidth: wraps(source) ? 80 : 0,
    indentSeq: !/^( *)[^\s#-][^\n]*:[ \t]*\n\1- /m.test(style),
    flowCollectionPadding: !/(?:: |- )[[{][^\s\]}]/.test(style),
  });
}
