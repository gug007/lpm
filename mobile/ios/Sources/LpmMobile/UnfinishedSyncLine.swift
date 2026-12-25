import SwiftUI

/// Under a project's name in the list while it is only part of one: a synced copy
/// still on its way here.
struct UnfinishedSyncLine: View {
    let sync: UnfinishedSync

    var body: some View {
        HStack(spacing: 4) {
            Image(systemName: sync.symbol).accessibilityHidden(true)
            Text(sync.mark)
        }
        .font(.caption)
        .foregroundStyle(sync.isHeldUp ? Color.orange : Color.secondary)
        .lineLimit(1)
    }
}
