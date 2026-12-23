import SwiftUI

/// The open pull requests in the project's repository whose review is asked of
/// you, newest activity first, one built on another after it. One opens to its
/// files, discussion and review.
struct PrInboxScreen: View {
    @Environment(AppModel.self) private var model
    let project: Project

    @State private var open: Int?
    @State private var asked = false

    private var name: String { project.name }
    private var store: PrReviewStore { model.prReview }
    private var prs: [WaitingPr]? { store.waiting[name] }

    var body: some View {
        List {
            if let prs {
                ForEach(prs) { pr in
                    Button { open = pr.number } label: { WaitingPrRow(pr: pr) }
                        .tint(.primary)
                }
            } else if let error = store.waitingErrors[name] {
                InlineDiffError(message: error) { store.loadWaiting(name, fresh: true) }
                    .listRowInsets(EdgeInsets())
            } else {
                HStack(spacing: 10) {
                    ProgressView().controlSize(.small)
                    Text("Asking GitHub…").font(.footnote).foregroundStyle(.secondary)
                }
            }
        }
        .overlay {
            if prs?.isEmpty == true {
                ContentUnavailableView("Nothing waiting on you", systemImage: "checkmark.circle",
                                       description: Text("No open pull request in this repository asks for your review."))
            }
        }
        .navigationTitle("Waiting for Your Review")
        .navigationBarTitleDisplayMode(.inline)
        .refreshable { store.loadWaiting(name, fresh: true) }
        .task(id: model.connection == .ready) {
            guard model.connection == .ready else { return }
            store.loadWaiting(name, fresh: !asked)
            asked = true
        }
        .navigationDestination(item: $open) { number in
            PrReviewScreen(project: project, number: number).environment(model)
        }
        .gitNotice(project: name, isActive: open == nil)
    }
}

/// One pull request in the list: its title, then who opened it, its size and checks.
private struct WaitingPrRow: View {
    let pr: WaitingPr

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: "arrow.triangle.pull")
                .foregroundStyle(pr.isDraft ? Color.secondary : Color.green)
                .frame(width: 22)
                .padding(.top, 2)
            VStack(alignment: .leading, spacing: 4) {
                Text(pr.title).font(.body.weight(.medium)).lineLimit(2)
                PrMetaLine(number: pr.number, author: pr.author, additions: pr.additions,
                           deletions: pr.deletions, files: pr.changedFiles, checks: pr.checks, draft: pr.isDraft)
                if let stack = pr.stack {
                    HStack(spacing: 4) {
                        Image(systemName: "square.3.layers.3d")
                        Text(stack.label).lineLimit(1)
                    }
                    .font(.caption)
                    .foregroundStyle(.secondary)
                }
            }
            Spacer(minLength: 4)
            Image(systemName: "chevron.right")
                .font(.footnote.weight(.semibold))
                .foregroundStyle(.tertiary)
                .padding(.top, 4)
        }
        .padding(.vertical, 2)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
}
