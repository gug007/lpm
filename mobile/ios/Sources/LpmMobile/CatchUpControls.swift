import SwiftUI

/// Replay, play or pause, and skip. A skipped reply stays unread.
struct CatchUpControls: View {
    let store: CatchUpStore
    let speech: SpeechStore

    private var replying: Bool { [.listening, .reviewing, .sending].contains(store.phase) }
    private var playing: Bool { store.phase == .reading && speech.mode == .speaking }

    var body: some View {
        HStack(spacing: 36) {
            SpeechTransportButton(systemImage: "arrow.counterclockwise", size: 24, label: "Replay", tint: .primary) {
                store.replay()
            }
            play
            SpeechTransportButton(systemImage: "forward.end.fill", size: 22, label: "Skip", tint: .primary) {
                store.skip()
            }
        }
        .frame(maxWidth: .infinity)
        .disabled(replying)
        .opacity(replying ? 0.35 : 1)
    }

    private var play: some View {
        Button {
            Haptics.tap()
            store.togglePlay()
        } label: {
            ZStack {
                Circle().fill(Color.primary)
                if speech.isLoading {
                    ProgressView().tint(Color(.systemBackground))
                } else {
                    Image(systemName: playing ? "pause.fill" : "play.fill")
                        .font(.system(size: 26, weight: .bold))
                        .foregroundStyle(Color(.systemBackground))
                        .contentTransition(.symbolEffect(.replace))
                }
            }
            .frame(width: 64, height: 64)
            .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .disabled(speech.isLoading)
        .accessibilityLabel(playing ? "Pause" : "Play")
    }
}
