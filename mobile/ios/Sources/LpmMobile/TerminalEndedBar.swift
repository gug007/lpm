import SwiftUI

/// In place of the composer once a terminal's process has ended: nothing typed
/// here could reach it, so this says so and offers the two ways on, as the
/// desktop's bar does. Restart shows only where the Mac can run it again, Close
/// only for a tab the Mac would close.
struct TerminalEndedBar: View {
    let label: String
    let ending: TerminalEnding
    let background: Color
    var scheme: ColorScheme = .dark
    var onRestart: (() -> Void)?
    var onClose: (() -> Void)?

    private var how: String {
        ending.gone ? "has ended" : "exited with code \(ending.code)"
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("\(label) \(how) — it no longer takes input.")
                .font(.footnote)
                .foregroundStyle(Color.primary.opacity(0.7))
                .lineLimit(2)
            HStack(spacing: 10) {
                if let onRestart {
                    Button(action: onRestart) {
                        Label {
                            Text("Restart")
                        } icon: {
                            if ending.restarting {
                                ProgressView().controlSize(.small)
                            } else {
                                Image(systemName: "arrow.clockwise")
                            }
                        }
                    }
                    .buttonStyle(.bordered)
                    .disabled(ending.restarting)
                }
                if let onClose {
                    Button(action: onClose) {
                        Label("Close tab", systemImage: "xmark")
                    }
                    .buttonStyle(.borderless)
                    .foregroundStyle(Color.primary.opacity(0.7))
                }
                Spacer(minLength: 0)
            }
            .font(.subheadline)
            .tint(.primary)
        }
        .terminalBottomBar(background, scheme: scheme)
    }
}
