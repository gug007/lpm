// "Foo", "Foo and Bar", "Foo, Bar and 3 more".
export function namesInShort(names: string[]): string {
  if (names.length <= 2) return names.join(" and ");
  return `${names.slice(0, 2).join(", ")} and ${names.length - 2} more`;
}
