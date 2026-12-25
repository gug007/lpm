import SwiftUI

/// One MCP server in the list: its name and how it's reached, the agents it works
/// in, the one thing wrong with it, its switch and its menu. A tap opens it. The
/// desktop's McpServerRow, McpServerMenu, McpAgentBadges and McpProblemChip.
struct McpServerRowView: View {
    let row: McpServerRow
    let hasProject: Bool
    let onOpen: () -> Void
    let onSetOn: (Bool, McpAgent?) async -> Void
    let onCopyJson: () -> Void
    let onRemove: () -> Void
    let onProblem: (McpProblem) -> Void

    /// The switch as flipped, until the Mac answers.
    @State private var flipped: Bool?

    var body: some View {
        HStack(alignment: .top, spacing: 8) {
            VStack(alignment: .leading, spacing: 4) {
                Button(action: onOpen) {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(row.name)
                            .font(.system(.subheadline, design: .monospaced).weight(.medium))
                            .foregroundStyle(row.on ? Color.primary : Color.secondary)
                            .lineLimit(1)
                        Text(row.detail.isEmpty ? "—" : row.detail)
                            .font(.system(.caption, design: .monospaced))
                            .foregroundStyle(Color.secondary)
                            .lineLimit(1)
                            .truncationMode(.tail)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                badges
            }
            VStack(alignment: .trailing, spacing: 2) {
                Toggle("", isOn: Binding(get: { flipped ?? row.on }, set: { flip($0, agent: nil) }))
                    .labelsHidden()
                    .disabled(!row.switchable || flipped != nil)
                    .accessibilityLabel("\(row.name): \(row.switchTitle(hasProject: hasProject))")
                if row.everywhere {
                    Text("All projects")
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                }
            }
            Menu { menu } label: {
                Image(systemName: "ellipsis")
                    .foregroundStyle(.secondary)
                    .frame(width: 28, height: 30)
                    .contentShape(Rectangle())
            }
            .accessibilityLabel("More for \(row.name)")
        }
        .buttonStyle(.borderless)
        .contextMenu { menu }
    }

    private var badges: some View {
        FlowLayout(spacing: 4) {
            ForEach(row.agents, id: \.agent) { a in
                HStack(spacing: 3) {
                    if a.everywhere {
                        Image(systemName: "globe").font(.system(size: 8))
                    }
                    Text(a.agent.label).strikethrough(!a.on)
                }
                .font(.caption2)
                .foregroundStyle(a.on ? Color.primary.opacity(0.75) : Color.secondary)
                .padding(.horizontal, 6)
                .padding(.vertical, 1)
                .background(Color(.secondarySystemFill), in: RoundedRectangle(cornerRadius: 4))
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("\(a.agent.label), \(a.on ? "on" : "off")")
            }
            if let problem = row.problem {
                Button { onProblem(problem) } label: {
                    HStack(spacing: 3) {
                        Image(systemName: "exclamationmark.triangle.fill").font(.system(size: 8))
                        Text(problem.short)
                    }
                    .font(.caption2)
                    .foregroundStyle(Color.orange)
                    .padding(.horizontal, 6)
                    .padding(.vertical, 1)
                    .background(Color.orange.opacity(0.12), in: RoundedRectangle(cornerRadius: 4))
                }
                .accessibilityLabel("\(problem.short): \(problem.text)")
            }
        }
    }

    @ViewBuilder
    private var menu: some View {
        Button(action: onOpen) { Label("Edit", systemImage: "pencil") }
            .disabled(!row.editable)
        ForEach(row.everywhereAgents, id: \.agent) { a in
            Button { flip(!a.on, agent: a.agent) } label: {
                Label(a.on ? "Turn off in Codex, all projects" : "Turn on in Codex, all projects", systemImage: "globe")
            }
        }
        Divider()
        Button(action: onCopyJson) {
            Label("Copy JSON", systemImage: "curlybraces")
            Text("Written values become ${NAME}")
        }
        .disabled(!row.editable)
        Divider()
        Button(role: .destructive, action: onRemove) { Label("Remove", systemImage: "trash") }
    }

    private func flip(_ on: Bool, agent: McpAgent?) {
        Haptics.tap()
        if agent == nil { flipped = on }
        Task {
            await onSetOn(on, agent)
            flipped = nil
        }
    }
}
