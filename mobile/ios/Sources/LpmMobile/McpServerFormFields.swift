import SwiftUI

/// The fields of an MCP server's edit screen. What's wrong shows once something
/// changed, one thing at a time, in the order the desktop checks.
struct McpServerFormFields: View {
    @Binding var draft: McpDraft
    @Binding var pasting: Bool
    /// A new server starts with a field for what its README shows, until that's used.
    @Binding var filled: Bool
    let list: McpServerList?
    let projectLabel: String
    /// Lets the saved server start in this project, leaving the form as it is.
    let onAllow: () -> Void

    var body: some View {
        let shown = draft.isDirty || draft.missingAccounts(in: list) ? draft.issue(in: list) : nil
        Form {
            if !filled { McpPasteField(onUse: use) }
            if let problem = draft.problem(in: list), ["missing", "approval", "trust"].contains(problem.kind) {
                Section {
                    McpNote(text: McpWords.blocked(problem, runsCommand: draft.transport == .stdio),
                            action: problem.kind == "approval" ? "Allow" : nil, onAction: onAllow)
                }
            }
            if let note = draft.note(in: list) { warning(note) }
            if pasting { McpPasteBox(onUse: use, onClose: { withAnimation { pasting = false } }) }
            Section {
                TextField("context7", text: Binding(get: { draft.name }, set: name))
                .font(.system(.body, design: .monospaced))
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .accessibilityLabel("Name")
                Picker("How the agent reaches it", selection: $draft.transport) {
                    ForEach(McpTransport.allCases) { Text($0.label).tag($0) }
                }
                .pickerStyle(.segmented)
                .labelsHidden()
            } header: {
                label("Name", invalid: shown?.field == .name)
            }
            if draft.transport == .stdio {
                Section {
                    TextField("npx -y @upstash/context7-mcp", text: Binding(get: { draft.command }, set: command))
                        .font(.system(.body, design: .monospaced))
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .accessibilityLabel("Command")
                } header: {
                    label("Command", invalid: shown?.field == .command)
                }
                Section {
                    TextField("", text: $draft.args, axis: .vertical)
                        .lineLimit(2...6)
                        .font(.system(.body, design: .monospaced))
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .accessibilityLabel("Arguments, one per line")
                } header: {
                    label("Arguments, one per line", invalid: false)
                }
                McpEntryRows(label: "Environment", noun: "variable", entries: $draft.env, invalid: shown?.field == .env,
                             secretNote: draft.secretNote)
            } else {
                Section {
                    TextField("https://mcp.example.com/mcp", text: Binding(get: { draft.url }, set: {
                        draft.url = $0.mcpTrimmed
                    }))
                    .font(.system(.body, design: .monospaced))
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .keyboardType(.URL)
                    .accessibilityLabel("URL")
                } header: {
                    label("URL", invalid: shown?.field == .url)
                }
                McpEntryRows(label: "Headers", noun: "header", entries: $draft.headers, invalid: shown?.field == .headers,
                             secretNote: draft.secretNote)
            }
            McpPlaceSection(draft: $draft, hasProject: list?.hasProject == true, projectLabel: projectLabel)
            McpAgentsSection(draft: $draft, invalid: shown?.field == .agents)
            if let shown { warning(shown.text) }
        }
    }

    private func use(_ server: McpPastedServer) {
        withAnimation {
            pasting = false
            filled = true
        }
        draft = draft.withPasted(server)
    }

    private func warning(_ text: String) -> some View {
        Section { McpNote(text: text) }
    }

    private func label(_ text: String, invalid: Bool) -> some View {
        Text(text)
            .textCase(nil)
            .foregroundStyle(invalid ? Color.orange : Color.secondary)
    }

    /// A name typed, or a server's JSON or `mcp add` line pasted there.
    private func name(_ next: String) {
        let pasted = Self.inserted(from: draft.name, to: next)
        if pasted.count > 1, let server = McpParse.parsePasted(pasted) { return use(server) }
        draft.name = next.replacingOccurrences(of: "\\s+", with: "-", options: .regularExpression)
    }

    /// A command typed, or pasted: a server's JSON or `mcp add` line fills the whole
    /// form, and a command line splits into the command, its arguments and its
    /// `KEY=value` variables.
    private func command(_ next: String) {
        let pasted = Self.inserted(from: draft.command, to: next)
        if pasted.count > 1 {
            if let server = McpParse.parsePasted(pasted) { return use(server) }
            if pasted.mcpTrimmed.contains(where: \.isWhitespace), let line = McpParse.fromCommandLine(pasted) {
                let env = draft.env
                draft = draft.withPasted(McpPastedServer(name: nil, transport: .stdio, command: line.command,
                                                         args: line.args, url: "", env: line.env, headers: [],
                                                         others: 0))
                draft.env = env + draft.env
                return
            }
        }
        draft.command = next
    }

    /// What went into `old` to make `new`: all of it when nothing was kept.
    static func inserted(from old: String, to new: String) -> String {
        let a = Array(old), b = Array(new)
        guard b.count > a.count else { return "" }
        var start = 0
        while start < a.count, a[start] == b[start] { start += 1 }
        var end = 0
        while end < a.count - start, a[a.count - 1 - end] == b[b.count - 1 - end] { end += 1 }
        return String(b[start..<(b.count - end)])
    }
}

/// Where the server is kept: with this project (shared through its files, or just
/// for this person in Claude Code), or for every project. The desktop's McpPlaceField.
private struct McpPlaceSection: View {
    @Binding var draft: McpDraft
    let hasProject: Bool
    let projectLabel: String

    var body: some View {
        Section {
            Picker("Where it's kept", selection: $draft.group) {
                Text("This project").tag(McpGroup.project)
                Text("All projects").tag(McpGroup.global)
            }
            .pickerStyle(.segmented)
            .labelsHidden()
            .disabled(!hasProject)
            if draft.group == .project {
                Toggle("Just for me", isOn: $draft.isPrivate)
            }
        } header: {
            Text("Where").textCase(nil)
        } footer: {
            if draft.group == .project {
                Text(draft.isPrivate
                     ? "Kept in your own Claude Code settings for this folder, never in the project's files."
                     : "Kept in the project's files, which are usually committed: everyone who clones it gets it.")
            } else if !hasProject {
                Text("Open a project to add a server to it")
            }
        }
    }
}

/// Which agents get the server. One that can't run what the form holds says why,
/// and can only be taken off. The desktop's McpAgentChips.
private struct McpAgentsSection: View {
    @Binding var draft: McpDraft
    let invalid: Bool

    var body: some View {
        Section {
            HStack(spacing: 8) {
                ForEach(McpAgent.allCases) { chip($0) }
                Spacer(minLength: 0)
            }
        } header: {
            Text("Works in").textCase(nil).foregroundStyle(invalid ? Color.orange : Color.secondary)
        } footer: {
            if let block = McpAgent.allCases.lazy.compactMap({ draft.agentBlock($0) }).first {
                Text(block)
            }
        }
    }

    private func chip(_ agent: McpAgent) -> some View {
        let picked = draft.agents.contains(agent)
        let block = draft.agentBlock(agent)
        let warn = picked && (block != nil || invalid)
        return Button {
            if picked { draft.agents.removeAll { $0 == agent } } else { draft.agents.append(agent) }
        } label: {
            HStack(spacing: 4) {
                if picked {
                    Image(systemName: "checkmark").font(.caption.weight(.semibold)).foregroundStyle(Color.green)
                }
                Text(agent.label)
            }
            .font(.subheadline)
            .foregroundStyle(picked ? Color.primary : Color.secondary)
            .padding(.horizontal, 10)
            .padding(.vertical, 5)
            .background(
                RoundedRectangle(cornerRadius: 7)
                    .fill(picked ? (warn ? Color.orange : Color.accentColor).opacity(0.1) : Color.clear)
            )
            .overlay(
                RoundedRectangle(cornerRadius: 7)
                    .strokeBorder(picked ? (warn ? Color.orange : Color.accentColor.opacity(0.5)) : Color.secondary.opacity(0.4),
                                  style: StrokeStyle(lineWidth: 1, dash: picked ? [] : [3]))
            )
        }
        .buttonStyle(.borderless)
        .disabled(block != nil && !picked)
        .opacity(block != nil && !picked ? 0.5 : 1)
        .accessibilityAddTraits(picked ? .isSelected : [])
        .accessibilityHint(block ?? "")
    }
}
