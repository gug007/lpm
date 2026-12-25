import SwiftUI

/// Over a project's tabs while its first sync isn't through. Going on with it, or
/// dropping it, is done on the desktop.
struct UnfinishedSyncSection: View {
    let sync: UnfinishedSync?

    var body: some View {
        if let sync {
            Section {
                Label {
                    (Text(sync.lead).foregroundStyle(sync.isHeldUp ? Color.orange : Color.primary)
                        + Text(sync.rest.isEmpty ? "" : " " + sync.rest).foregroundStyle(.secondary))
                        .font(.subheadline)
                        .fixedSize(horizontal: false, vertical: true)
                } icon: {
                    Image(systemName: sync.symbol)
                        .foregroundStyle(sync.isHeldUp ? Color.orange : Color.secondary)
                }
                .accessibilityElement(children: .combine)
            }
        }
    }
}
