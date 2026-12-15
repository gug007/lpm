import SwiftUI

/// One pull request waiting on your review: what it is, its files with your notes
/// on their lines, its discussion and reviewers, then your review: Comment,
/// Approve or Request changes, with a summary, sent through `gh` on the Mac.
struct PrReviewScreen: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL
    let project: Project
    let number: Int

    @State private var showFiles = false
    @State private var showConversation = false
    @State private var describing = false

    private var key: PrKey { PrKey(project: project.name, number: number) }
    private var store: PrReviewStore { model.prReview }
    private var pr: PrDetails? { store.details[key] }
    private var discussion: PrDiscussion? { store.discussions[key] }
    private var noteCount: Int { store.notes[key]?.count ?? 0 }

    var body: some View {
        Group {
            if let pr {
                list(pr)
            } else if let error = store.detailErrors[key] {
                List { InlineDiffError(message: error) { store.load(key, fresh: true) }.listRowInsets(EdgeInsets()) }
            } else {
                ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .navigationTitle("#\(number)")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if let url = pr.flatMap({ URL(string: $0.url) }) {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { openURL(url) } label: { Label("Open on GitHub", systemImage: "arrow.up.right.square") }
                }
            }
        }
        .task(id: model.connection == .ready) {
            guard model.connection == .ready else { return }
            store.load(key)
            if store.files[key] == nil { store.loadFiles(key) }
        }
        .navigationDestination(isPresented: $showFiles) {
            PrFilesScreen(key: key, title: pr?.title ?? "").environment(model)
        }
        .navigationDestination(isPresented: $showConversation) {
            PrConversationScreen(number: number, discussion: discussion).environment(model)
        }
        .onChange(of: store.submitted[key]) { _, verdict in
            guard let verdict else { return }
            store.closedOnSubmitted(key)
            model.git.announce(project.name, "\(verdict.submitted) #\(number)")
            dismiss()
        }
    }

    private func list(_ pr: PrDetails) -> some View {
        List {
            Section {
                VStack(alignment: .leading, spacing: 6) {
                    Text(pr.title).font(.headline)
                    PrMetaLine(number: pr.number, author: pr.author, additions: pr.additions,
                               deletions: pr.deletions, files: pr.changedFiles, checks: pr.checks, draft: pr.isDraft)
                    if !pr.head.isEmpty, !pr.base.isEmpty {
                        Text("\(pr.head) → \(pr.base)")
                            .font(.caption.monospaced())
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                            .truncationMode(.middle)
                    }
                }
                .padding(.vertical, 2)
                if !pr.body.isEmpty {
                    Text(pr.body)
                        .font(.callout)
                        .lineLimit(describing ? nil : 4)
                        .onTapGesture { withAnimation { describing.toggle() } }
                        .accessibilityHint(describing ? "" : "Shows the whole description")
                }
            }
            Section {
                row("Files changed", symbol: "doc.text.magnifyingglass", value: filesValue(pr)) { showFiles = true }
                row("Conversation", symbol: "text.bubble", value: conversationValue) { showConversation = true }
            }
            if !pr.reviewers.isEmpty {
                Section("Reviewers") {
                    ForEach(pr.reviewers) { PrReviewerRow(reviewer: $0) }
                }
            }
            if pr.isOpen {
                PrReviewComposer(key: key, mine: pr.mine, noteCount: noteCount) { showFiles = true }
            } else {
                Section { Text("This pull request is \(pr.state.lowercased()).").foregroundStyle(.secondary) }
            }
        }
        .refreshable { store.load(key, fresh: true) }
    }

    private func filesValue(_ pr: PrDetails) -> String {
        let files = pr.changedFiles == 1 ? "1 file" : "\(pr.changedFiles) files"
        guard noteCount > 0 else { return files }
        return noteCount == 1 ? "1 note" : "\(noteCount) notes"
    }

    private var conversationValue: String {
        let count = discussion?.notes.count ?? 0
        return count == 1 ? "1 comment" : "\(count) comments"
    }

    private func row(_ title: String, symbol: String, value: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 12) {
                Image(systemName: symbol).foregroundStyle(.secondary).frame(width: 24)
                Text(title).foregroundStyle(.primary)
                Spacer(minLength: 8)
                Text(value).foregroundStyle(.secondary).monospacedDigit()
                Image(systemName: "chevron.right")
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(.tertiary)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}

/// A reviewer and where their review stands.
struct PrReviewerRow: View {
    let reviewer: PrReviewer

    var body: some View {
        HStack {
            Image(systemName: symbol).foregroundStyle(color).frame(width: 24)
            Text(reviewer.login)
            Spacer(minLength: 8)
            Text(reviewer.label).font(.subheadline).foregroundStyle(color)
        }
        .accessibilityElement(children: .combine)
    }

    private var symbol: String {
        switch reviewer.state {
        case .approved: "checkmark.circle.fill"
        case .changes: "exclamationmark.circle.fill"
        case .commented: "text.bubble"
        case .waiting: "clock"
        }
    }

    private var color: Color {
        switch reviewer.state {
        case .approved: .green
        case .changes: .orange
        case .commented, .waiting: .secondary
        }
    }
}
