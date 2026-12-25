import SwiftUI

/// Stops the agent, as Esc in its terminal would: in Send's seat while nothing is typed,
/// and a quieter disc `beside` it once something is.
struct ComposerStopButton: View {
    /// Tapped, and the agent hasn't stopped yet: another tap does nothing.
    let stopping: Bool
    var beside = false
    let action: () -> Void

    private var ink: Color { beside ? .primary : Color(.systemBackground) }

    var body: some View {
        Button(action: action) {
            Group {
                if stopping {
                    ProgressView()
                        .controlSize(.small)
                        .tint(ink)
                } else {
                    Image(systemName: "stop.fill")
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundStyle(ink)
                }
            }
            .frame(width: 32, height: 32)
            .background(beside ? Color.primary.opacity(0.12) : Color.primary, in: Circle())
            .frame(width: 36, height: 36)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .allowsHitTesting(!stopping)
        .accessibilityLabel(stopping ? "Stopping…" : "Stop the agent")
    }
}
