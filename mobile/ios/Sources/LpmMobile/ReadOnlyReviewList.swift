import SwiftUI

/// Changes there's nothing to do to but read: the last turn's, or the branch's own.
/// Every file with its whole diff and a Viewed mark of its own, kept under `key`.
struct ReadOnlyReviewList<Empty: View, Footer: View>: View {
    @Environment(AppModel.self) private var model
    let project: Project
    let key: String
    let title: String
    let files: [GitFile]
    let review: ChangedPicture.Review
    let onAsk: (AskContext) -> Void
    let onComment: (ReviewCommentDraft) -> Void
    let reload: () -> Void
    /// Over the list while there are no files.
    @ViewBuilder let empty: Empty
    @ViewBuilder let footer: Footer

    @State private var collapsed: [String: Bool] = [:]
    @State private var pins = HeaderPins()

    var body: some View {
        ScrollViewReader { proxy in
            List {
                if !files.isEmpty {
                    Section {
                        ReviewSummary(title: title, total: files.count, viewed: viewedCount)
                            .listRowInsets(EdgeInsets())
                            .listRowSeparator(.hidden)
                    }
                    ForEach(files) { file in
                        GitFileSection(
                            project: key,
                            file: file,
                            picture: ChangedPicture(project: project.name, path: file.path, status: file.status,
                                                    oldPath: file.oldPath, review: review, stamp: file.stamp),
                            selected: true,
                            collapsed: isCollapsed(file.path),
                            toggleSelected: nil,
                            toggleCollapsed: { toggleCollapsed(file.path) },
                            toggleViewed: {
                                toggleViewedInPlace(model.git, key: key, path: file.path,
                                                    wasOpen: !isCollapsed(file.path), collapsed: $collapsed,
                                                    pins: pins, proxy: proxy)
                            },
                            onAsk: { onAsk(AskContext(path: file.path, diffText: $0)) },
                            onComment: onComment,
                            onDiscard: nil,
                            pins: pins
                        )
                    }
                }
            }
            .listStyle(.plain)
            .listSectionSpacing(0)
            .environment(\.defaultMinListRowHeight, HunkSeparator.height)
            .refreshable {
                reload()
                try? await Task.sleep(nanoseconds: 600_000_000)
            }
            .overlay { if files.isEmpty { empty } }
            .safeAreaInset(edge: .bottom, spacing: 0) {
                VStack(spacing: 0) { footer }
            }
            .toolbar {
                if !files.isEmpty {
                    ToolbarItem(placement: .topBarTrailing) {
                        ReviewJumpMenu(key: key, files: files, proxy: proxy)
                    }
                }
            }
        }
        .onAppear(perform: reload)
        .onChange(of: model.git.changedSinceViewed[key]) { _, changed in
            for path in (changed ?? [:]).keys { collapsed[path] = nil }
        }
    }

    private var viewedCount: Int {
        files.filter { model.git.isViewed(key, path: $0.path) }.count
    }

    private func isCollapsed(_ path: String) -> Bool {
        collapsed[path] ?? model.git.isViewed(key, path: path)
    }

    private func toggleCollapsed(_ path: String) {
        let now = !isCollapsed(path)
        withAnimation(.easeInOut(duration: 0.15)) { collapsed[path] = now }
    }
}
