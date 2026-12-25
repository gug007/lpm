import { describe, expect, it } from "vitest";
import { agentPromptCommand } from "./agentPromptCommand";
import { promptAgent, withoutTask } from "./promptSlot";

const typed = (cmd: string) => agentPromptCommand(cmd, "fix it", false);

describe("a prompt in place of an action's own task", () => {
  it.each([
    [`claude "x"`, `claude 'fix it'`],
    [`claude "Review my changes"`, `claude 'fix it'`],
    [`claude /review`, `claude 'fix it'`],
    [`claude 'Don'\\''t stop'`, `claude 'fix it'`],
    [`claude -p "x"`, `claude -p 'fix it'`],
    [`claude "x" -p --output-format json`, `claude 'fix it' -p --output-format json`],
    [`claude --dangerously-skip-permissions "x y"`, `claude --dangerously-skip-permissions 'fix it'`],
    [`claude --model opus --effort high "x y" --verbose`, `claude --model opus --effort high 'fix it' --verbose`],
    [`claude --allowedTools "Bash(git *)" Edit -- "x y"`, `claude --allowedTools "Bash(git *)" Edit -- 'fix it'`],
    [`claude --settings '{"ultracode":true}' "x y"`, `claude --settings '{"ultracode":true}' 'fix it'`],
    [`claude "x y" --add-dir ../lib`, `claude 'fix it' --add-dir ../lib`],
    [`CLAUDE_CONFIG_DIR="$HOME/work" /opt/bin/claude "x y"`, `CLAUDE_CONFIG_DIR="$HOME/work" /opt/bin/claude 'fix it'`],
    [`cd "my app" && npx claude "x y"`, `cd "my app" && npx claude 'fix it'`],
    [`codex "x"`, `codex 'fix it'`],
    [`codex -m gpt-6 -c 'model_reasoning_effort="high"' "x y"`, `codex -m gpt-6 -c 'model_reasoning_effort="high"' 'fix it'`],
    [`codex exec "x"`, `codex exec 'fix it'`],
    [`codex --full-auto exec --json "x" -m gpt-6`, `codex --full-auto exec --json 'fix it' -m gpt-6`],
    [`codex -p review "x y"`, `codex -p review 'fix it'`],
    [`gemini "x"`, `gemini 'fix it'`],
    [`gemini -m flash -p "x" --yolo`, `gemini -m flash -p 'fix it' --yolo`],
    [`gemini --prompt-interactive="x y" -y`, `gemini --prompt-interactive='fix it' -y`],
    [`opencode --prompt "x" --model a/b`, `opencode --prompt 'fix it' --model a/b`],
    [`opencode ../app --prompt=x`, `opencode ../app --prompt='fix it'`],
    [`opencode run "x"`, `opencode run 'fix it'`],
    [`opencode run --model a/b "x y" --auto`, `opencode run --model a/b 'fix it' --auto`],
    [`claude "x y"\n`, `claude 'fix it'\n`],
  ])("%s", (cmd, expected) => {
    expect(promptAgent(cmd) ? typed(cmd) : null).toBe(expected);
  });
});

describe("a prompt for an agent with no task", () => {
  it.each([
    ["claude", `claude 'fix it'`],
    ["claude --permission-mode auto", `claude --permission-mode auto 'fix it'`],
    [`claude --append-system-prompt "$(cat rules.md)"`, `claude --append-system-prompt "$(cat rules.md)" 'fix it'`],
    ["claude --resume abc --model opus", `claude --resume abc --model opus 'fix it'`],
    [`claude --model opus --allowedTools Edit "Bash(git *)"`, `claude --model opus 'fix it' --allowedTools Edit "Bash(git *)"`],
    ["codex exec -i shot.png", `codex exec 'fix it' -i shot.png`],
    ["codex resume --last", `codex resume --last 'fix it'`],
    ["gemini -p", `gemini -p 'fix it'`],
    ["opencode", `opencode --prompt 'fix it'`],
    ["opencode ~/app -m a/b", `opencode ~/app -m a/b --prompt 'fix it'`],
    ["opencode run", `opencode run 'fix it'`],
    ["cat notes.md | claude -p", `cat notes.md | claude -p 'fix it'`],
  ])("%s", (cmd, expected) => {
    expect(promptAgent(cmd)).not.toBeNull();
    expect(typed(cmd)).toBe(expected);
  });
});

describe("a task that can't be told apart", () => {
  it.each([
    `cat notes.md | claude -p "sum it up"`,
    `claude -p "sum it up" | tee log`,
    `claude "x y" && echo "all done now"`,
    `claude "x y"\necho done`,
    `claude "$(cat task.md)"`,
    "claude \"`cat task.md`\"",
    `claude $(cat task.md)`,
    `claude < task.md`,
    `claude "one" "two"`,
    `claude "one"' two'`,
    `claude fix the tests`,
    `claude --some-new-flag "x y"`,
    `claude --debug "x y"`,
    `codex exec -`,
    `codex resume abc "x y"`,
    `opencode run fix the tests`,
    `opencode serve`,
    `gemini -p "one" "two"`,
    `bash -c "cd app; claude 'x y'"`,
    `claude "x y`,
  ])("%s", (cmd) => expect(promptAgent(cmd)).toBeNull());
});

describe("withoutTask", () => {
  it("leaves the agent and its options, for a prompt pasted into it", () => {
    expect(withoutTask(`claude --model opus "x y" --verbose`)).toBe("claude --model opus --verbose");
    expect(withoutTask(`gemini -y -i "x y"`)).toBe("gemini -y");
    expect(withoutTask("claude --model opus")).toBe("claude --model opus");
  });
});
