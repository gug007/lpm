import SwiftUI
import UIKit

/// One changed file as its own section (GitHub "Files changed" style): a header
/// that pins while its diff scrolls — collapse chevron, status letter, name over
/// folder and +N −M, the "Wrap" and "Viewed" toggles, a "…" menu — over the whole
/// diff, one List row per block, edge-to-edge. Diffs fetch lazily on first
/// appearance; the List virtualizes the rows, so even huge diffs render fully with
/// no cap.
struct GitFileSection: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dynamicTypeSize) private var typeSize
    let project: String
    let file: GitFile
    /// The file's two versions, when it's a picture.
    let picture: ChangedPicture?
    let selected: Bool
    /// The changes ticked in it, once it no longer goes in or stays out as a whole.
    var pick: CommitPick?
    let collapsed: Bool
    /// Includes or excludes the file from the commit; nil for a file already
    /// committed (the Branch scope).
    let toggleSelected: (() -> Void)?
    let toggleCollapsed: () -> Void
    let toggleViewed: () -> Void
    let onAsk: (String) -> Void
    /// Opens a comment on one of the file's lines, new or already there.
    let onComment: (ReviewCommentDraft) -> Void
    /// Asks to discard this file's changes; nil when the Mac can't.
    let onDiscard: (() -> Void)?
    let pins: HeaderPins

    @State private var expanded = false
    @AppStorage("gitReview.wrap") private var wrap = true
    @AppStorage(DiffWhitespace.hiddenKey) private var hidesWhitespace = false
    private let softCap = 600

    private var key: String { model.git.diffKey(project, file.path) }
    private var result: GitDiffResult? { model.git.diffs[key] }
    private var loading: Bool { model.git.diffLoading.contains(key) }
    private var error: String? { model.git.diffError[key] }
    private var parsed: ParsedDiff? { model.git.parsedDiff(project, path: file.path) }
    private var shown: ParsedDiff? {
        model.git.shownDiff(project, path: file.path, hidesWhitespace: hidesWhitespace)
    }
    private var viewed: Bool { model.git.isViewed(project, path: file.path) }
    private var comments: [ReviewComment] { model.reviewComments.comments(project, path: file.path) }
    private var promptDiff: String {
        guard let result, !result.binary else { return "" }
        return ParsedDiff.promptDiff(result.diff)
    }

    var body: some View {
        Section {
            if !collapsed {
                content
            }
        } header: {
            header
                .id("file-" + file.path)
                .onAppear {
                    if result == nil && !loading { model.git.loadDiff(project, path: file.path) }
                }
        }
    }

    // MARK: header

    /// At the largest text sizes the name gets lines of its own and the
    /// toggles go under it, so neither is cut short.
    @ViewBuilder
    private var headerContent: some View {
        if typeSize.isAccessibilitySize {
            VStack(alignment: .leading, spacing: 8) {
                HStack(alignment: .top, spacing: 8) {
                    nameButton
                    moreMenu
                }
                HStack(spacing: 8) {
                    toggles
                }
                .padding(.leading, 22)
            }
        } else {
            HStack(spacing: 8) {
                nameButton
                toggles
                moreMenu
            }
        }
    }

    private var nameButton: some View {
        let stacked = typeSize.isAccessibilitySize
        return Button(action: toggleCollapsed) {
            HStack(spacing: 8) {
                Image(systemName: "chevron.down")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(Color.secondary)
                    .rotationEffect(.degrees(collapsed ? -90 : 0))
                    .frame(width: 14)
                GitStatusBadge(status: file.status)
                VStack(alignment: .leading, spacing: 2) {
                    Text(file.name)
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(Color.primary)
                        .lineLimit(stacked ? 3 : 1)
                        .truncationMode(.middle)
                    detailLine
                }
                Spacer(minLength: 4)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(file.path)
        .accessibilityValue(collapsed ? "Collapsed" : "Expanded")
        .accessibilityAddTraits(.isButton)
    }

    @ViewBuilder
    private var toggles: some View {
        // Long diff lines wrap to the screen (the default) or scroll sideways,
        // one choice for every file.
        TogglePill(label: "Wrap", tint: .accentColor, on: wrap) { wrap.toggle() }

        TogglePill(
            label: "Viewed",
            icon: viewed ? "checkmark.circle.fill" : "circle",
            tint: .green,
            on: viewed,
            action: toggleViewed
        )
    }

    private var moreMenu: some View {
        Menu {
            menuItems
        } label: {
            Image(systemName: "ellipsis")
                .font(.system(size: 15, weight: .semibold))
                .foregroundStyle(Color.secondary)
                .frame(width: 32, height: 32)
                .contentShape(Rectangle())
        }
        .accessibilityLabel("More")
    }

    private var header: some View {
        headerContent
            .padding(.leading, 12)
            .padding(.trailing, 6)
            .padding(.vertical, 8)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Color(.secondarySystemBackground))
            // A bare Divider over an HStack takes its axis and draws a vertical line.
            .overlay(alignment: .bottom) { VStack(spacing: 0) { Divider() } }
            .contentShape(Rectangle())
            .contextMenu { menuItems }
            .onGeometryChange(for: CGFloat.self) { $0.frame(in: .global).maxY } action: {
                pins.header(file.path, bottom: $0)
            }
            .listRowInsets(EdgeInsets())
            .textCase(nil)
    }

    /// The folder, the change counts once parsed, and "Excluded" when the file is
    /// left out of the commit.
    private var detailLine: some View {
        HStack(spacing: 6) {
            if let changed = model.git.changedSinceViewed(project, path: file.path) {
                Text("Changed since viewed · \(changed.formatted(.relative(presentation: .named)))")
                    .foregroundStyle(.orange)
                    .lineLimit(1)
            } else if !file.directory.isEmpty {
                Text(file.directory)
                    .lineLimit(typeSize.isAccessibilitySize ? 2 : 1)
                    .truncationMode(.head)
            }
            if let parsed {
                DiffStat(added: parsed.addedCount, removed: parsed.removedCount)
                    .fixedSize(horizontal: !typeSize.isAccessibilitySize, vertical: false)
            }
            if !comments.isEmpty {
                HStack(spacing: 3) {
                    Image(systemName: "text.bubble.fill")
                    Text("\(comments.count)")
                }
                .foregroundStyle(.orange)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(comments.count == 1 ? "1 comment" : "\(comments.count) comments")
            }
            if toggleSelected != nil && !selected {
                Text("Excluded")
                    .foregroundStyle(.orange)
            } else if let left = pick?.leftText {
                Text(left)
                    .foregroundStyle(.orange)
                    .fixedSize(horizontal: !typeSize.isAccessibilitySize, vertical: false)
            }
        }
        .font(.caption)
        .foregroundStyle(Color.secondary)
    }

    @ViewBuilder
    private var menuItems: some View {
        Button { onAsk(promptDiff) } label: {
            Label("Ask agent…", systemImage: "sparkles")
        }
        if let toggleSelected {
            Button(action: toggleSelected) {
                let whole = selected && pick?.leavesSome != true
                Label(whole ? "Exclude from Commit" : selected ? "Include All Changes" : "Include in Commit",
                      systemImage: whole ? "minus.circle" : "plus.circle")
            }
        }
        Button {
            UIPasteboard.general.string = file.path
        } label: {
            Label("Copy Path", systemImage: "doc.on.doc")
        }
        HideWhitespaceToggle()
        if let onDiscard {
            Divider()
            Button(role: .destructive, action: onDiscard) {
                Label("Discard Changes…", systemImage: "trash")
            }
            .disabled(model.git.discarding.contains(project))
        }
    }

    // MARK: diff

    @ViewBuilder
    private var content: some View {
        if let result {
            if result.binary {
                stateRow { BinaryFileRow(picture: picture) }
            } else if result.diff.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                stateRow { InlineNote(icon: "doc.plaintext", text: "No changes to show") }
            } else if let shown, shown.blocks.isEmpty, parsed?.blocks.isEmpty == false {
                stateRow { InlineNote(icon: "doc.plaintext", text: DiffWhitespace.onlyWhitespace) }
            } else if let parsed = shown {
                let blocks = shownBlocks(parsed)
                let comments = comments
                let loose = loose(comments, parsed, in: blocks)
                if !loose.isEmpty {
                    looseRow(loose)
                }
                ForEach(blocks) { block in
                    blockRow(block, parsed, comments, first: loose.isEmpty && block.id == blocks.first?.id)
                }
                if blocks.count < parsed.blocks.count {
                    showAllRow(total: parsed.lines.count)
                } else if let gap = model.git.gapBelow(project, path: file.path, in: parsed) {
                    gapRow(gap)
                }
            } else {
                stateRow { InlineDiffLoading() }
            }
        } else if let error {
            stateRow { DiffLoadFailed(reason: error) { model.git.loadDiff(project, path: file.path) } }
        } else {
            stateRow { InlineDiffLoading() }
        }
    }

    /// Whole blocks up to the soft line cap (unless expanded), so a monster file
    /// doesn't realize thousands of merged-Text lines at once. The cap applies from
    /// line zero; blocks are chunked (≤48 lines) so the first block always fits and
    /// something still renders.
    private func shownBlocks(_ parsed: ParsedDiff) -> [DiffBlock] {
        if expanded { return parsed.blocks }
        var result: [DiffBlock] = []
        var lines = 0
        for block in parsed.blocks {
            if block.kind == .code {
                if lines + block.lineCount > softCap { break }
                lines += block.lineCount
            }
            result.append(block)
        }
        if result.count < parsed.blocks.count, result.last?.kind == .hunk {
            result.removeLast()
        }
        return result
    }

    /// The comments on lines `blocks` don't show.
    private func loose(_ comments: [ReviewComment], _ parsed: ParsedDiff, in blocks: [DiffBlock]) -> [ReviewComment] {
        guard !comments.isEmpty else { return [] }
        let shown = Set(blocks.flatMap(\.lines).flatMap { ReviewComment.on(parsed.lines[$0.id], in: comments) }.map(\.id))
        return comments.filter { !shown.contains($0.id) }
    }

    private func looseRow(_ comments: [ReviewComment]) -> some View {
        VStack(spacing: 0) {
            ForEach(comments) { ReviewCommentCard(comment: $0, loose: true, onEdit: edit) }
        }
        .modifier(FirstRowTracker(path: file.path, pins: pins))
        .listRowInsets(EdgeInsets())
        .listRowSeparator(.hidden)
    }

    private func edit(_ comment: ReviewComment) {
        onComment(ReviewCommentDraft(comment: comment, key: project, diff: result?.diff))
    }

    @ViewBuilder
    private func blockRow(_ block: DiffBlock, _ parsed: ParsedDiff, _ comments: [ReviewComment],
                          first: Bool) -> some View {
        if block.kind == .hunk {
            gapRow(block.gap, context: block.hunkContext, indent: block.indentHint, first: first)
        } else {
            CommentableDiffBlock(block: block, lines: parsed.lines, comments: comments, wrap: wrap,
                                 onLine: { ReviewComment(path: file.path, on: $0).map(edit) }, onEdit: edit)
                .modifier(FirstRowTracker(path: first ? file.path : nil, pins: pins))
                .listRowInsets(EdgeInsets())
                .listRowSeparator(.hidden)
                .listRowBackground(Color(.systemBackground))
        }
    }

    private func gapRow(_ gap: DiffGap?, context: String = "", indent: Int = 0, first: Bool = false) -> some View {
        HunkSeparator(gap: gap, context: context, indent: indent, step: gap.flatMap(step)) {
            guard let gap else { return }
            // The lines put back don't push the file's last changes past the cap.
            guard let shown else { return }
            if shownBlocks(shown).count == shown.blocks.count { expanded = true }
            model.git.openGap(gap, project, path: file.path, in: shown)
        }
        .modifier(FirstRowTracker(path: first ? file.path : nil, pins: pins))
        .listRowInsets(EdgeInsets())
        .listRowSeparator(.hidden)
        .listRowBackground(Color(.secondarySystemFill))
    }

    private func step(_ gap: DiffGap) -> DiffGapsStore.Step? {
        let step = model.git.gaps.steps[model.git.diffKey(project, file.path)]
        switch step {
        case .loading(gap), .failed(gap): return step
        default: return nil
        }
    }

    private func showAllRow(total: Int) -> some View {
        Button {
            withAnimation(.easeInOut(duration: 0.15)) { expanded = true }
        } label: {
            HStack(spacing: 6) {
                Image(systemName: "arrow.down")
                Text("Show all \(total) lines")
            }
            .font(.footnote.weight(.medium))
            .frame(maxWidth: .infinity, alignment: .center)
            .padding(.vertical, 12)
        }
        .buttonStyle(.plain)
        .foregroundStyle(.tint)
        .listRowInsets(EdgeInsets())
        .listRowSeparator(.hidden)
        .listRowBackground(Color(.secondarySystemGroupedBackground))
    }

    private func stateRow<V: View>(@ViewBuilder _ content: () -> V) -> some View {
        content()
            .modifier(FirstRowTracker(path: file.path, pins: pins))
            .listRowInsets(EdgeInsets())
            .listRowSeparator(.hidden)
    }
}

/// Reports where a file's first diff row sits, for telling a pinned header; a
/// nil path (any later row) reports nothing. Goes inside the list row modifiers,
/// which only take effect outermost.
private struct FirstRowTracker: ViewModifier {
    let path: String?
    let pins: HeaderPins

    @ViewBuilder
    func body(content: Content) -> some View {
        if let path {
            content.onGeometryChange(for: CGFloat.self) { $0.frame(in: .global).minY } action: {
                pins.firstRow(path, top: $0)
            }
        } else {
            content
        }
    }
}
