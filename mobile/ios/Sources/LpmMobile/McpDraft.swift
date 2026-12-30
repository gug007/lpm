import Foundation

// The MCP server form's state: what it shows, how it turns into what
// `mcpServerSave` takes, and what's wrong with it before it's sent. The desktop's
// mcpDraft.ts.

struct McpEntryDraft: Identifiable, Equatable {
    let id = UUID()
    var key: String
    /// Read from the agent's shell environment, `value` naming the variable.
    var fromShell = false
    /// Typed text, or the variable's name; "" with `hidden` keeps the value there.
    var value: String
    /// A value is written in the file and wasn't sent here.
    var hidden = false
    /// The key the kept value is under in the file.
    var was: String?

    static func blank(_ key: String = "", _ value: String = "") -> McpEntryDraft {
        McpEntryDraft(key: key, value: value)
    }

    init(key: String, fromShell: Bool = false, value: String, hidden: Bool = false, was: String? = nil) {
        self.key = key
        self.fromShell = fromShell
        self.value = value
        self.hidden = hidden
        self.was = was
    }

    init(_ e: McpFormEntry) {
        self.init(key: e.key, fromShell: e.fromShell != nil, value: e.fromShell ?? e.value ?? "", hidden: e.hidden,
                  was: e.hidden ? e.key : nil)
    }

    /// `${NAME}` alone is a shell variable; anything else is the value itself.
    init(pasted e: McpPastedEntry) {
        let shell = e.value.range(of: "^\\$\\{[A-Za-z_][A-Za-z0-9_]*\\}$", options: .regularExpression) != nil
        self.init(key: e.key, fromShell: shell, value: shell ? String(e.value.dropFirst(2).dropLast()) : e.value)
    }

    /// Typed into a field that hides it: kept in the file, or named like a secret.
    var looksSecret: Bool { hidden || (namedSecret && !value.contains("${")) }

    /// A key, token or password that is, or on saving would be, in the file as text.
    var isSecretText: Bool {
        if fromShell || (value.isEmpty && !hidden) || value.contains("${") { return false }
        return namedSecret || value.mcpMatches("^\\S{20,}$")
    }

    private var namedSecret: Bool {
        key.range(of: "key|token|secret|pass|auth|credential|cookie|pat\\b|^pat|sk_",
                  options: [.regularExpression, .caseInsensitive]) != nil
    }

    /// The variable it reads from the shell unless told another: its own name, spelled
    /// the way a shell takes one.
    var shellName: String {
        if key.isEmpty || key.mcpMatches("^[A-Za-z_][A-Za-z0-9_]*$") { return key }
        let spelled = key.replacingOccurrences(of: "[^A-Za-z0-9_]", with: "_", options: .regularExpression)
        return (spelled.first?.isNumber == true ? "_" + spelled : spelled).uppercased()
    }

    mutating func readFromShell() {
        value = shellName
        fromShell = true
    }
}

struct McpIssue: Equatable {
    enum Field { case name, command, url, env, headers, agents }
    let field: Field
    let text: String
}

struct McpDraft: Equatable {
    var original: McpServerForm?
    var name = ""
    var group: McpGroup
    var isPrivate = false
    var transport: McpTransport = .stdio
    var command = ""
    /// One argument per line.
    var args = ""
    var url = ""
    var env: [McpEntryDraft] = []
    var headers: [McpEntryDraft] = []
    var agents: [McpAgent] = [.claude, .codex]

    var isNew: Bool { original == nil }

    static func new(hasProject: Bool) -> McpDraft {
        McpDraft(group: hasProject ? .project : .global)
    }

    init(group: McpGroup) {
        self.group = group
    }

    init(_ form: McpServerForm) {
        original = form
        name = form.name
        group = form.group
        isPrivate = form.isPrivate
        transport = form.transport
        command = form.command
        args = form.args.joined(separator: "\n")
        url = form.url
        env = form.env.map(McpEntryDraft.init)
        headers = form.headers.map(McpEntryDraft.init)
        agents = form.agents
    }

    func withPasted(_ p: McpPastedServer) -> McpDraft {
        var d = self
        if d.name.isEmpty {
            d.name = (p.name ?? "").replacingOccurrences(of: "[^A-Za-z0-9_-]", with: "-", options: .regularExpression)
        }
        d.transport = p.transport
        d.command = p.command
        d.args = p.args.joined(separator: "\n")
        d.url = p.url
        d.env = p.env.map { McpEntryDraft(pasted: $0) }
        d.headers = p.headers.map { McpEntryDraft(pasted: $0) }
        if p.transport == .sse { d.agents.removeAll { $0 == .codex } }
        return d
    }

    /// What `mcpServerSave` takes: only what the transport uses, and a value kept in
    /// the file sent back as null, naming where it was.
    var input: McpServerInput {
        let stdio = transport == .stdio
        return McpServerInput(name: name.mcpTrimmed, previous: original?.key, group: group,
                              isPrivate: group == .project && isPrivate, transport: transport,
                              command: stdio ? command.mcpTrimmed : "", args: stdio ? Self.args(of: args) : [],
                              url: stdio ? "" : url.mcpTrimmed, env: stdio ? Self.inputs(env) : [],
                              headers: stdio ? [] : Self.inputs(headers), agents: agents, base: original?.base ?? [:])
    }

    static func args(of text: String) -> [String] {
        text.components(separatedBy: "\n").map(\.mcpTrimmed).filter { !$0.isEmpty }
    }

    private static func inputs(_ list: [McpEntryDraft]) -> [McpEntryInput] {
        list.filter { !$0.key.mcpTrimmed.isEmpty || !$0.value.mcpTrimmed.isEmpty }.map { e in
            let kept = e.hidden && e.value.isEmpty
            return McpEntryInput(key: e.key.mcpTrimmed, value: e.fromShell || kept ? nil : e.value,
                                 fromShell: e.fromShell ? e.value.mcpTrimmed : nil,
                                 was: kept && !e.fromShell ? e.was : nil)
        }
    }

    var isDirty: Bool {
        var from = original.map(McpDraft.init) ?? .new(hasProject: group == .project)
        from.original = original
        let plain = { (d: McpDraft) -> McpServerInput in
            var input = d.input
            input.base = [:]
            input.previous = nil
            return input
        }
        return plain(self) != plain(from)
    }

    /// The same edit over the server as its files hold it now, so another save knows
    /// what it replaces. Gone from them, it's a new server. A value it kept that isn't
    /// written there any more has to be typed again.
    func rebased(on now: McpServerForm?) -> McpDraft {
        func kept(_ list: [McpEntryDraft], _ there: [McpFormEntry]) -> [McpEntryDraft] {
            list.map { e in
                guard e.hidden, !there.contains(where: { $0.hidden && $0.key == e.was }) else { return e }
                var typed = e
                typed.hidden = false
                typed.was = nil
                return typed
            }
        }
        var d = self
        d.original = now
        d.env = kept(env, now?.env ?? [])
        d.headers = kept(headers, now?.headers ?? [])
        return d
    }

    /// What the list says is wrong with the server being edited.
    func problem(in list: McpServerList?) -> McpProblem? {
        original.flatMap { form in list?.servers.first { $0.key == form.key }?.problem }
    }

    /// Some Claude Code accounts don't have it: saving is what adds it to them, so
    /// there's something to save with nothing changed.
    func missingAccounts(in list: McpServerList?) -> Bool {
        problem(in: list)?.kind == "accounts" && agents.contains(.claude)
    }

    /// What saving does about the server's problem, said before it's saved.
    func note(in list: McpServerList?) -> String? {
        if missingAccounts(in: list) { return problem(in: list)?.text }
        guard let problem = problem(in: list), problem.kind == "differs" else { return nil }
        return "\(problem.text) Saving here changes it there too."
    }

    /// Why `agent` can't be picked for what the form holds, else nil.
    func agentBlock(_ agent: McpAgent) -> String? {
        guard agent == .codex else { return nil }
        if transport == .sse { return "Codex doesn't support SSE servers." }
        if group == .project && isPrivate { return "Codex has no servers kept just for you in one project." }
        let renamed = env.first { $0.fromShell && !$0.value.mcpTrimmed.isEmpty && $0.value.mcpTrimmed != $0.key.mcpTrimmed }
        if transport == .stdio, let renamed {
            return "Codex passes a shell variable only under its own name: \(renamed.key) must come from $\(renamed.key)."
        }
        return nil
    }

    private static let nameRule = "^[A-Za-z0-9_-]{1,64}$"
    private static let varRule = "^[A-Za-z_][A-Za-z0-9_]*$"
    private static let headerRule = "^[A-Za-z0-9!#$%&'*+.^_`|~-]+$"

    private static func entriesIssue(_ list: [McpEntryDraft], _ field: McpIssue.Field) -> McpIssue? {
        var seen = Set<String>()
        for e in list {
            let key = e.key.mcpTrimmed
            if key.isEmpty && e.value.mcpTrimmed.isEmpty { continue }
            guard key.mcpMatches(field == .env ? varRule : headerRule) else {
                return McpIssue(field: field, text: key.isEmpty
                    ? "Give every value a name."
                    : "\(key) can't be a \(field == .env ? "variable" : "header") name.")
            }
            if seen.contains(key.lowercased()) { return McpIssue(field: field, text: "\(key) is there twice.") }
            seen.insert(key.lowercased())
            if e.fromShell && !e.value.mcpTrimmed.mcpMatches(varRule) {
                return McpIssue(field: field, text: "Name the shell variable \(key) comes from.")
            }
            if !e.fromShell && !e.hidden && e.value.isEmpty {
                return McpIssue(field: field, text: "Type a value for \(key).")
            }
        }
        return nil
    }

    /// The first thing wrong with the form, in the order the desktop checks.
    func issue(in list: McpServerList?) -> McpIssue? {
        let name = name.mcpTrimmed
        if name.isEmpty { return McpIssue(field: .name, text: "Name the server.") }
        if name != original?.name && !name.mcpMatches(Self.nameRule) {
            return McpIssue(field: .name, text: "Use letters, digits, - and _ in the name.")
        }
        let key = "\(group.rawValue):\(name)"
        if key != original?.key, list?.servers.contains(where: { $0.key == key }) == true {
            return McpIssue(field: .name, text:
                "There's already a server named \(name) \(group == .project ? "in this project" : "in Global").")
        }
        if transport == .stdio {
            if command.mcpTrimmed.isEmpty { return McpIssue(field: .command, text: "Type the command that starts the server.") }
            if let issue = Self.entriesIssue(env, .env) { return issue }
        } else {
            if !url.mcpTrimmed.mcpMatches("^https?://\\S+$") {
                return McpIssue(field: .url, text: "Type the server's address, starting with https://.")
            }
            if let issue = Self.entriesIssue(headers, .headers) { return issue }
        }
        if agents.isEmpty { return McpIssue(field: .agents, text: "Pick at least one agent.") }
        if let block = agents.lazy.compactMap({ self.agentBlock($0) }).first {
            return McpIssue(field: .agents, text: block)
        }
        return nil
    }

    /// Secret-looking values typed into a file that's usually committed, which the
    /// form asks about before saving.
    var committedSecrets: [String] {
        guard group == .project, !isPrivate else { return [] }
        return (transport == .stdio ? env : headers)
            .filter { !$0.value.isEmpty && $0.isSecretText }
            .map(\.key.mcpTrimmed)
            .filter { !$0.isEmpty }
    }

    /// The files a save writes, as the project or ~ names them.
    var savedFiles: [String] {
        agents.map { agent in
            if group == .global { return agent == .claude ? "~/.claude.json" : "~/.codex/config.toml" }
            if agent == .codex { return ".codex/config.toml" }
            return isPrivate ? "~/.claude.json" : ".mcp.json"
        }
    }

    var savedIn: String {
        let files = savedFiles.map { group == .project && $0 == "~/.claude.json" ? "\($0) (this folder)" : $0 }
        return files.isEmpty ? "" : "Saved in \(files.joined(separator: " and "))"
    }

    /// What a key, token or password written as text says under it; nil where a save
    /// writes no file.
    var secretNote: String? {
        let files = savedFiles
        guard !files.isEmpty else { return nil }
        let committed = group == .project && !isPrivate ? ", which \(files.count == 1 ? "is" : "are") usually committed" : ""
        return "Plain text in \(McpWords.and(files))\(committed)."
    }
}

extension String {
    /// JavaScript's `trim()`.
    var mcpTrimmed: String { trimmingCharacters(in: .whitespacesAndNewlines) }

    func mcpMatches(_ pattern: String) -> Bool {
        range(of: pattern, options: .regularExpression) != nil
    }
}
