import Foundation

/// How an agent CLI reads its command line: the flags by what follows each (nothing, one
/// value, every word up to the next flag, the prompt itself), the words that lead to a
/// prompt of their own (`codex exec "…"`), and those that carry on a conversation. A flag
/// not listed may take anything after it. Mirrors the desktop's AGENT_FLAGS.
private struct AgentFlags {
    let alone: Set<String>
    let one: Set<String>
    let several: Set<String>
    var prompt: Set<String> = []
    var promptWords: Set<String> = []
    var sessionWords: Set<String> = []

    static let of: [String: AgentFlags] = [
        "claude": AgentFlags(
            alone: ["--allow-dangerously-skip-permissions", "--chrome", "--dangerously-skip-permissions",
                    "--disable-slash-commands", "--ide", "--no-chrome", "--strict-mcp-config", "--verbose", "-p",
                    "--print", "-c", "--continue", "--fork-session", "--bare", "--brief", "--safe-mode", "--restricted",
                    "--ax-screen-reader", "--no-session-persistence", "--include-partial-messages",
                    "--include-hook-events", "--replay-user-messages"],
            one: ["--agent", "--agents", "--append-system-prompt", "--effort", "--fallback-model", "--model",
                  "--permission-mode", "--plugin-dir", "--setting-sources", "--settings", "--system-prompt",
                  "--session-id", "-r", "--resume", "-n", "--name", "--output-format", "--input-format",
                  "--json-schema", "--max-turns", "--max-budget-usd", "--debug-file", "--permission-prompt-tool",
                  "--plugin-url"],
            several: ["--add-dir", "--allowed-tools", "--allowedTools", "--disallowed-tools", "--disallowedTools",
                      "--mcp-config", "--tools"],
            sessionWords: ["resume"]),
        "codex": AgentFlags(
            alone: ["--full-auto", "--dangerously-bypass-approvals-and-sandbox", "--dangerously-bypass-hook-trust",
                    "--yolo", "--approve-for-me", "--search", "--oss", "--last", "--all", "--no-alt-screen",
                    "--strict-config", "--worktree", "--json", "--ephemeral", "--skip-git-repo-check"],
            one: ["-c", "--config", "-m", "--model", "-p", "--profile", "-s", "--sandbox", "-a", "--ask-for-approval",
                  "-C", "--cd", "--add-dir", "--enable", "--disable", "--local-provider", "--output-schema", "-o",
                  "--output-last-message", "--color"],
            several: ["-i", "--image"],
            promptWords: ["exec", "e", "review"],
            sessionWords: ["resume", "fork"]),
        "gemini": AgentFlags(
            alone: ["-y", "--yolo", "-d", "--debug", "-s", "--sandbox", "--checkpointing", "--screen-reader",
                    "--skip-trust"],
            one: ["-m", "--model", "-r", "--resume", "--approval-mode", "-o", "--output-format", "--session-id",
                  "--session-file"],
            several: ["-e", "--extensions", "--include-directories", "--policy", "--allowed-tools",
                      "--allowed-mcp-server-names"],
            prompt: ["-p", "--prompt", "-i", "--prompt-interactive"]),
        "opencode": AgentFlags(
            alone: ["-c", "--continue", "--auto", "--fork", "--thinking", "--print-logs", "--standalone"],
            one: ["-m", "--model", "-s", "--session", "--agent", "--port", "--hostname", "--log-level", "--server",
                  "--format", "--title"],
            several: ["-f", "--file"],
            prompt: ["--prompt"],
            promptWords: ["run"]),
    ]
}

private enum Taking { case nothing, one, several, prompt, unknown }
private enum Reads { case prompt, folder, session }

private extension String {
    var hasQuote: Bool { contains { $0 == "\"" || $0 == "'" } }

    func hits(_ pattern: String) -> Bool { range(of: pattern, options: .regularExpression) != nil }

    /// One quoted string or a slash command: words the agent would take as its task.
    var isTask: Bool {
        if hits(#"^(?s:"(?:[^"\\]|\\.)*"|'[^']*'(?:\\''[^']*')*)$"#) { return !hits(#"^(?s:"(?:[^\\]|\\.)*?(?:\$\(|`))"#) }
        return hits(#"^/[\w:-]+$"#)
    }
}

/// Whether a prompt can be handed to the `agent` that `cmd` starts, in place of a task the
/// command brings of its own: not when that task can't be told apart from the rest with
/// certainty (a pipe, a script, several quoted parts, `$(…)`). Mirrors the desktop's promptSlot.
func takesPrompt(_ cmd: String, agent: String) -> Bool {
    guard let flags = AgentFlags.of[agent], let (before, words) = agentWords(in: cmd, of: agent),
          !before.withoutQuoted.hasQuote, let tasks = ownTasks(words, flags, folder: agent == "opencode") else { return false }
    return tasks == 0 || !before.withoutQuoted.hits(#"[|<>()`\n]"#)
}

/// How many tasks the words after an agent's name bring it: none, one, or nil when they
/// can't be told.
private func ownTasks(_ words: [String], _ flags: AgentFlags, folder: Bool) -> Int? {
    var tasks = 0
    var taking = Taking.nothing
    var reads = folder ? Reads.folder : .prompt
    var first = true
    var flagsOver = false
    for word in words {
        if taking == .one {
            taking = .nothing
        } else if !flagsOver, word.hasPrefix("-") {
            if taking == .prompt || word == "-" { return nil }
            let parts = word.split(separator: "=", maxSplits: 1, omittingEmptySubsequences: false).map(String.init)
            let name = parts[0]
            let prompt = flags.prompt.contains(name)
            flagsOver = word == "--"
            if parts.count > 1 || flagsOver || flags.alone.contains(name) { taking = .nothing }
            else if prompt { taking = .prompt }
            else { taking = flags.one.contains(name) ? .one : flags.several.contains(name) ? .several : .unknown }
            if parts.count > 1, prompt {
                if parts[1].hasQuote, !parts[1].isTask { return nil }
                tasks += 1
            }
        } else if taking == .prompt {
            if word.hasQuote, !word.isTask { return nil }
            tasks += 1
            taking = .nothing
        } else if taking == .several {
            continue
        } else if taking == .unknown {
            if word.hasQuote { return nil }
        } else {
            let leads = first
            first = false
            if leads, flags.promptWords.contains(word) {
                reads = .prompt
                first = true
            } else if leads, flags.sessionWords.contains(word) {
                reads = .session
            } else if reads == .prompt, word.isTask {
                tasks += 1
            } else if reads == .session ? word.hasQuote : !(reads == .folder && leads && word.hits(#"^["'.~]|/"#)) {
                return nil
            }
        }
    }
    return tasks > 1 || (tasks == 1 && taking == .prompt) ? nil : tasks
}
