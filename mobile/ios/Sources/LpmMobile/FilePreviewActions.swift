import SwiftUI
import UIKit
import WebKit

/// The text a preview or a mini app shows, as code or as a page, for the bar's Find.
/// Set while that view is up.
@Observable @MainActor
final class PreviewTextHandle {
    @ObservationIgnored private weak var view: UIView?
    private(set) var attached = false

    func attach(_ view: UIView) {
        self.view = view
        attached = true
    }

    /// The view that takes over can be up before the one it replaces goes.
    func detach(_ view: UIView) {
        guard self.view === view || self.view == nil else { return }
        self.view = nil
        attached = false
    }

    var findInteraction: UIFindInteraction? {
        (view as? UITextView)?.findInteraction ?? (view as? WKWebView)?.findInteraction
    }

    func find() {
        findInteraction?.presentFindNavigator(showingReplace: false)
    }
}

/// The steps after reading a file: mention it in the prompt of the tab it was
/// opened from, see its diff when it has changes, find in it, copy its path.
struct FilePreviewActions: View {
    let onMention: (() -> Void)?
    let onDiff: (() -> Void)?
    let onFind: (() -> Void)?
    var onEdit: (() -> Void)?
    let onCopyPath: () -> Void
    @State private var copied = false

    var body: some View {
        HStack(spacing: 0) {
            if let onMention { item("Mention", systemImage: "at", action: onMention) }
            if let onDiff { item("Diff", systemImage: "plus.forwardslash.minus", action: onDiff) }
            if let onFind { item("Find", systemImage: "magnifyingglass", action: onFind) }
            if let onEdit { item("Edit", systemImage: "pencil", action: onEdit) }
            item(copied ? "Copied" : "Copy Path", systemImage: copied ? "checkmark" : "doc.on.doc") {
                onCopyPath()
                Haptics.success()
                copied = true
            }
        }
        .padding(.horizontal, 8)
        .padding(.top, 6)
        .background(.bar)
        .task(id: copied) {
            guard copied else { return }
            try? await Task.sleep(for: .seconds(1.5))
            copied = false
        }
    }

    private func item(_ title: String, systemImage: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            VStack(spacing: 3) {
                Image(systemName: systemImage)
                    .font(.system(size: 18, weight: .regular))
                    .frame(height: 22)
                Text(title)
                    .font(.caption2)
                    .lineLimit(1)
            }
            .frame(maxWidth: .infinity, minHeight: 48)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .foregroundStyle(Color.accentColor)
    }
}
