import SwiftUI

/// The replies that follow, as many as fit, and what hearing one does.
struct CatchUpNext: View {
    @Environment(AppModel.self) private var model
    let store: CatchUpStore

    private static let shown = 3

    var body: some View {
        let next = Array(store.upNext.prefix(Self.shown))
        VStack(alignment: .leading, spacing: 8) {
            if !next.isEmpty {
                Text("Up next")
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(.secondary)
                ViewThatFits(in: .vertical) {
                    ForEach(Array((1...next.count).reversed()), id: \.self) { count in
                        VStack(alignment: .leading, spacing: 10) {
                            ForEach(next.prefix(count), content: row)
                        }
                    }
                }
                .frame(maxHeight: CGFloat(next.count) * 48, alignment: .top)
            }
            if model.canArchiveAgents && model.keepFinishedAgents {
                Text("A reply heard to its end is marked read.")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func row(_ item: CatchUpItem) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(item.reply.row.title)
                .font(.subheadline.weight(.semibold))
            TimelineView(.everyMinute) { context in
                Text(item.detail(now: context.date))
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
        }
        .lineLimit(1)
        .accessibilityElement(children: .combine)
    }
}
