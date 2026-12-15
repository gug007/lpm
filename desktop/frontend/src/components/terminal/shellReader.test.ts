import { describe, expect, it } from "vitest";
import { ShellReader } from "./shellReader";

// Reads lines until the command ends; null when they run out first.
function read(lines: string[]): string | null {
  const reader = new ShellReader();
  for (const line of lines) if (!reader.push(line)) return reader.text;
  return null;
}

describe("ShellReader", () => {
  it("ends a plain command on its line", () => {
    expect(read(["npm install", "npm test"])).toBe("npm install");
    expect(read(["npm run dev &", "npm test"])).toBe("npm run dev &");
    expect(read(["git stash pop stash@{0}"])).toBe("git stash pop stash@{0}");
    expect(read(["find . -name '*.log' -exec ls {} \;"])).toBe("find . -name '*.log' -exec ls {} \;");
  });

  it("joins lines continued with a backslash or an operator", () => {
    expect(read(["docker run \\", "  -p 80:80 \\", "  app"])).toBe("docker run -p 80:80 app");
    expect(read(["cd web &&  # the app", "npm test"])).toBe("cd web && npm test");
  });

  it("keeps the breaks inside quotes and brackets", () => {
    expect(read(["echo 'a # b", "  c' d"])).toBe("echo 'a # b\n  c' d");
    expect(read(["echo $(", "  date", ")"])).toBe("echo $(\n  date\n)");
    expect(read(['echo "a \\"', 'b"'])).toBe('echo "a \\"\nb"');
  });

  it("reads a heredoc to its word", () => {
    expect(read(["cat <<EOF", "it's", " EOF", "EOF"])).toBe("cat <<EOF\nit's\n EOF\nEOF");
    expect(read(["cat <<-EOF", "a", "  EOF"])).toBe("cat <<-EOF\na\nEOF");
    expect(read(["cat <<A <<B", "1", "A", "2", "B"])).toBe("cat <<A <<B\n1\nA\n2\nB");
    expect(read(["cat <<EOF &&", "a", "EOF", "npm test"])).toBe("cat <<EOF &&\na\nEOF\nnpm test");
    expect(read(["git commit -m \"$(cat <<'EOF'", "Fix", "EOF", ')"'])).toBe("git commit -m \"$(cat <<'EOF'\nFix\nEOF\n)\"");
    expect(read(["cat <<<hello"])).toBe("cat <<<hello");
  });

  it("says what a break would mean", () => {
    const after = (line: string) => new ShellReader().breakAfter(line);
    expect(after("npm install")).toBe("shell");
    expect(after('git commit -m "Fix')).toBe("text");
    expect(after('python3 -c "import sys')).toBe("exact");
    expect(after("cat <<EOF")).toBe("exact");
  });
});
