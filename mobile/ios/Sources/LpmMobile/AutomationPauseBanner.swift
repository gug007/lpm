import SwiftUI

/// Over the list while nothing starts by itself, and until when that is.
struct AutomationPauseBanner: View {
    let pause: AutomationsPause
    let busy: Bool
    let onResume: () -> Void

    var body: some View {
        let until = pause.untilText()
        HStack(alignment: .center, spacing: 12) {
            Image(systemName: "pause.fill")
                .font(.footnote)
                .foregroundStyle(.orange)
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                Text("Automations are paused\(until.isEmpty ? "" : " \(until)").")
                    .font(.subheadline.weight(.semibold))
                Text("Nothing starts by itself\(until.isEmpty ? " until you resume them" : ""). Run now still works.")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading)
            Button("Resume") {
                Haptics.tap()
                onResume()
            }
            .font(.subheadline.weight(.semibold))
            .buttonStyle(.bordered)
            .buttonBorderShape(.capsule)
            .controlSize(.small)
            .disabled(busy)
        }
        .padding(.vertical, 2)
    }
}
