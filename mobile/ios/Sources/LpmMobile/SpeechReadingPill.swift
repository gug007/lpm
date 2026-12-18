import SwiftUI

/// What a message being read aloud shows in place of its speaker button: whether it's
/// preparing, reading or paused, with bars that move while the voice does. A tap stops
/// it, as the button that started it; held, it switches the engine or the speed.
struct SpeechReadingPill: View {
    @Environment(AppModel.self) private var model
    let action: () -> Void

    var body: some View {
        let store = model.speech
        Menu {
            SpeechQuickMenu()
        } label: {
            HStack(spacing: 6) {
                if store.isLoading {
                    ProgressView()
                        .controlSize(.small)
                        .scaleEffect(0.7)
                        .tint(.accentColor)
                        .frame(width: 12, height: 12)
                } else {
                    SpeechLevelBars(moving: store.mode == .speaking)
                }
                Text(store.isLoading ? "Preparing" : store.mode == .paused ? "Paused" : "Reading")
            }
            .font(.footnote.weight(.semibold))
            .foregroundStyle(Color.accentColor)
            .padding(.horizontal, 10)
            .frame(height: 26)
            .background(Color.accentColor.opacity(0.12), in: Capsule())
            .frame(minHeight: 30)
            .contentShape(Capsule())
        } primaryAction: { action() }
        .buttonStyle(.plain)
        .padding(.horizontal, 4)
        .accessibilityLabel("Stop reading")
    }
}

private struct SpeechLevelBars: View {
    let moving: Bool
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        let live = moving && !reduceMotion
        TimelineView(.animation(paused: !live)) { context in
            let time = context.date.timeIntervalSinceReferenceDate
            HStack(spacing: 2) {
                ForEach(0..<3, id: \.self) { i in
                    Capsule().frame(width: 2.5, height: 12 * level(i, time, live: live))
                }
            }
            .frame(height: 12)
        }
        .accessibilityHidden(true)
    }

    private func level(_ i: Int, _ time: TimeInterval, live: Bool) -> CGFloat {
        guard live else { return [0.55, 1, 0.7][i] }
        return 0.35 + 0.65 * (0.5 + 0.5 * sin(time * 2 * .pi / 0.9 - Double(i) * 0.7))
    }
}
