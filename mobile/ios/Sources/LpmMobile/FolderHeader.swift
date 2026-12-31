import SwiftUI

/// A sidebar folder: a chevron that opens or closes it, its name and how many it
/// holds. Closed, a second line says what the agents inside need.
struct FolderHeader: View {
    let name: String
    let count: Int
    let expanded: Bool
    var rollup = FolderRollup()
    let toggle: () -> Void

    var body: some View {
        Button(action: toggle) {
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 8) {
                    chevron
                    Text(name).fontWeight(.medium)
                    Spacer()
                    Text("\(count)").font(.caption).foregroundStyle(.secondary)
                }
                if !expanded, !rollup.isEmpty {
                    HStack(spacing: 8) {
                        chevron.hidden()
                        rollup.text.font(.caption).lineLimit(1)
                    }
                }
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    private var chevron: some View {
        Image(systemName: expanded ? "chevron.down" : "chevron.right")
            .font(.caption2).foregroundStyle(.secondary)
    }
}
