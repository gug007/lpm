import SwiftUI

/// The lines about what is asked, on a card: a prompt's command in monospace,
/// so it reads exactly as it will run.
struct ItemDetails: View {
    let item: WatchItem

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            ForEach(Array(item.details.enumerated()), id: \.offset) { index, line in
                if index == item.code {
                    Text(line)
                        .font(.system(.footnote, design: .monospaced))
                } else {
                    Text(line)
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 10)
        .padding(.vertical, 8)
        .background(RoundedRectangle(cornerRadius: 12).fill(Color.white.opacity(0.1)))
    }
}
