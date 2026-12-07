import SwiftUI

/// One open review comment, as the desktop's PR card shows it: who said what
/// where, its replies, and answering or resolving it on GitHub.
struct PrReviewThreadRow: View {
    let thread: ReviewThread
    let busy: ReviewThreadWork?
    let onOpen: () -> Void
    let onReply: () -> Void
    let onResolve: () -> Void

    var body: some View {
        let first = thread.comments[0]
        VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text(first.author).font(.subheadline.weight(.semibold))
                Spacer(minLength: 0)
                if !thread.path.isEmpty {
                    Button(action: onOpen) {
                        Text(thread.place).font(.caption.monospaced()).foregroundStyle(Color.secondary)
                            .lineLimit(1).truncationMode(.head)
                    }
                    .accessibilityHint("Opens the file")
                }
            }
            if thread.outdated {
                Text("On lines that have changed since").font(.caption).foregroundStyle(.secondary)
            }
            Text(first.body).font(.callout).lineLimit(4)
            ForEach(Array(thread.comments.dropFirst().enumerated()), id: \.offset) { _, reply in
                (Text(reply.author).fontWeight(.semibold).foregroundStyle(.primary) + Text(" ") + Text(reply.body))
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .lineLimit(3)
                    .padding(.leading, 10)
                    .overlay(alignment: .leading) {
                        Capsule().fill(Color(.separator)).frame(width: 2)
                    }
            }
            HStack(spacing: 20) {
                Button(action: onReply) { label("Reply", busy == .reply) }
                Button(action: onResolve) { label("Resolve", busy == .resolve) }
            }
            .font(.subheadline)
            .disabled(busy != nil)
            .padding(.top, 2)
        }
        .buttonStyle(.borderless)
        .padding(.vertical, 2)
    }

    private func label(_ title: String, _ working: Bool) -> some View {
        HStack(spacing: 5) {
            if working { ProgressView().controlSize(.mini) }
            Text(title)
        }
    }
}
