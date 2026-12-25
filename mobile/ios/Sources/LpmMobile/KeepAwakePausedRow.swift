import SwiftUI

/// Keep awake is on, but the Mac can sleep: why.
struct KeepAwakePausedRow: View {
    let note: String

    var body: some View {
        Label {
            VStack(alignment: .leading, spacing: 3) {
                Text("Keep awake is paused")
                    .fontWeight(.semibold)
                Text(note)
                    .font(.subheadline)
                    .foregroundStyle(.orange)
            }
        } icon: {
            Image(systemName: "cup.and.saucer")
                .foregroundStyle(.secondary)
        }
        .accessibilityElement(children: .combine)
    }
}
