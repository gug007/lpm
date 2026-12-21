import SwiftUI

/// The usage rows as a list section, after the projects on the projects list
/// and after a project's own sections on its screen. It scrolls with the list;
/// `rest` pushes it down to rest at the bottom while the list above is short,
/// and keeps it hidden until that spot is known.
///
/// On the projects list the tags speak for the main accounts, since nothing is
/// selected; on a project's screen they speak for that project, and an expanded
/// Claude account row switches the project to it. The accounts in use and any near
/// their limit come first, the others fold into one line.
struct UsageRowsSection: View {
    @Environment(AppModel.self) private var model
    @Environment(\.detailOpener) private var opener
    var project: Project?
    var rest = UsageRest(shown: true)
    @State private var expanded: Set<String> = []
    @State private var unfolded = false
    @State private var clock = Date()

    var body: some View {
        let now = clock.timeIntervalSince1970 * 1000
        let rows = model.currentUsageRows(at: clock)
        let inUse = model.claudeAccounts?.inUse(project, parent: project.flatMap { model.parentProject(of: $0) })
        // Switching needs an account beyond the main login, as the Claude Account menu does.
        let switches = project != nil && model.claudeAccounts?.hasAdded == true
        // An SSH project's agents use no account of this Mac's: the main one stands in.
        let current = (inUse ?? model.claudeAccounts?.inUse(nil, parent: nil))?.current
        let codexCurrent = codexInUse
        let marks = UsageAccountMarks(rows: rows, claude: inUse, codex: codexCurrent)
        let fold = foldUsageRows(rows, current: current ?? claudeMainLogin,
                                 codexCurrent: codexCurrent ?? codexMainLogin)

        if !rows.isEmpty {
            Section {
                ForEach(unfolded ? fold.shown + fold.folded : fold.shown) { row in
                    UsageRowView(
                        row: row,
                        mark: marks.of(row),
                        inUse: inUse,
                        expanded: expanded.contains(row.id),
                        now: now,
                        macNow: model.usage.macMillis(clock),
                        toggle: { toggle(row.id) },
                        onSwitch: switches ? { switchTo($0) } : nil
                    )
                    .modifier(UsageListRow(id: row.id, shown: rest.shown))
                }
                if !fold.folded.isEmpty {
                    UsageFoldLine(folded: fold.folded.count, expanded: unfolded) { unfolded.toggle() }
                        .modifier(UsageListRow(id: UsageFoldLine.id, shown: rest.shown))
                }
            } header: {
                header
                    .opacity(rest.shown ? 1 : 0)
                    .accessibilityHidden(!rest.shown)
            }
        }
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 0) {
            Color.clear.frame(height: rest.gap)
            HStack {
                Text("Usage")
                    .font(.footnote)
                    .textCase(.uppercase)
                    .foregroundStyle(.secondary)
                Spacer()
                Group {
                    if let opener {
                        Button("Details") { opener.route(.usage) }
                    } else {
                        NavigationLink {
                            UsageScreen()
                        } label: {
                            Text("Details")
                        }
                    }
                }
                .font(.subheadline)
                .textCase(nil)
            }
        }
        // Reset countdowns keep moving between readings.
        .task {
            while !Task.isCancelled {
                clock = Date()
                try? await Task.sleep(nanoseconds: 30_000_000_000)
            }
        }
    }

    /// The Codex account new sessions use: the project's, or the main login on the
    /// projects list. Nil for an SSH project.
    private var codexInUse: String? {
        guard let project else { return codexMainLogin }
        return model.codexAccounts?.inUse(project, parent: model.parentProject(of: project))
    }

    private func toggle(_ id: String) {
        withAnimation(.snappy(duration: 0.25)) {
            if expanded.contains(id) { expanded.remove(id) } else { expanded.insert(id) }
        }
    }

    /// The main login is pinned as "", as the Claude Account menu writes it.
    private func switchTo(_ account: String) {
        guard let project else { return }
        model.setClaudeAccount(project, .pin(account == claudeMainLogin ? "" : account))
    }
}

/// A row of the section, hidden until the section's spot is known.
private struct UsageListRow: ViewModifier {
    let id: String
    let shown: Bool

    func body(content: Content) -> some View {
        content
            // Rules span the row, as its bar does.
            .alignmentGuide(.listRowSeparatorLeading) { _ in 0 }
            .opacity(shown ? 1 : 0)
            .listRowBackground(shown ? nil : Color.clear)
            .listRowSeparator(shown ? .automatic : .hidden)
            .accessibilityHidden(!shown)
            .tracksListRow(ListEdgeRow.usageID(id))
    }
}

extension AppModel {
    /// The usage rows as of `date`, as the projects list and a project's screen
    /// show them.
    func currentUsageRows(at date: Date) -> [UsageRow] {
        usageRows(usage.snapshot, today: usage.today, accounts: claudeAccounts?.accounts ?? [],
                  codexAccounts: codexAccounts?.accounts ?? [],
                  now: date.timeIntervalSince1970 * 1000, macNow: usage.macMillis(date))
    }
}
