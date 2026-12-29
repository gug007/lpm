import SwiftUI

/// Asks a Claude account for a fresh reading: small beside the age of one that is
/// getting old, large in place of the numbers of one that is.
struct UsageReadButton: View {
    let reader: UsageReader
    var large = false

    var body: some View {
        if large {
            button.buttonStyle(.borderedProminent).controlSize(.small)
        } else {
            button.font(.caption2.weight(.semibold)).buttonStyle(.bordered).controlSize(.mini)
        }
    }

    private var button: some View {
        Button(action: reader.read) {
            HStack(spacing: large ? 6 : 4) {
                if reader.busy {
                    ProgressView().controlSize(.mini)
                } else {
                    Image(systemName: "arrow.clockwise")
                }
                Text(reader.busy ? "Reading…" : "Read it now")
            }
            .fixedSize()
        }
        .buttonBorderShape(.capsule)
        .disabled(reader.busy)
    }
}
