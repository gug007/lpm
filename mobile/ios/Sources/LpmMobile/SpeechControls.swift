import SwiftUI

/// Play and pause on a filled circle, the mini player's and the full player's; a
/// spinner while the Mac renders, when there's nothing to pause yet.
struct SpeechPlayPauseButton: View {
    let store: SpeechStore
    var diameter: CGFloat = 38
    var glyph: CGFloat = 15

    var body: some View {
        Button {
            Haptics.tap()
            store.togglePause()
        } label: {
            ZStack {
                Circle().fill(Color.accentColor)
                if store.isLoading {
                    ProgressView().controlSize(diameter > 50 ? .regular : .small).tint(.white)
                } else {
                    Image(systemName: store.mode == .paused ? "play.fill" : "pause.fill")
                        .font(.system(size: glyph, weight: .bold))
                        .foregroundStyle(.white)
                        .contentTransition(.symbolEffect(.replace))
                }
            }
            .frame(width: diameter, height: diameter)
            .frame(width: max(44, diameter), height: max(44, diameter))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(store.isLoading)
        .accessibilityLabel(store.mode == .paused ? "Play" : "Pause")
    }
}

struct SpeechTransportButton: View {
    let systemImage: String
    let size: CGFloat
    let label: String
    let tint: Color
    let action: () -> Void

    var body: some View {
        Button {
            Haptics.tap()
            action()
        } label: {
            Image(systemName: systemImage)
                .font(.system(size: size, weight: .medium))
                .foregroundStyle(tint)
                .frame(width: 44, height: 44)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(label)
    }
}

extension SpeechStore {
    /// The reading's title, or what it is when it has none.
    var displayTitle: String { title.isEmpty ? "Read aloud" : title }

    /// Where the voice is, in a line: the time through a clip, which has a timeline,
    /// else the sentence, which is all the phone's own voice can say.
    var placeText: String {
        if isLoading { return elapsedText }
        if canSeek { return "\(elapsedText) / \(Self.clock(duration))" }
        return "Sentence \((segment ?? 0) + 1) of \(max(segmentCount, 1))"
    }

    /// Whose answer it is and where the voice is in it: "docs-site · 0:12 / 0:31".
    var barText: String { [subtitle, placeText].filter { !$0.isEmpty }.joined(separator: " · ") }

    var elapsedText: String { isLoading ? "Preparing audio…" : Self.clock(elapsed) }

    /// Time left when there is a clip to measure it against; otherwise how far
    /// through the text the voice is, the only honest number the synthesizer gives.
    var trailingText: String {
        duration > 0
            ? "-" + Self.clock(duration - elapsed)
            : "\(Int((progress * 100).rounded()))%"
    }

    var rateBinding: Binding<Double> {
        Binding(get: { self.rate }, set: { self.setRate($0) })
    }

    private static func clock(_ seconds: TimeInterval) -> String {
        MacKeepAwake.clock(seconds, rounding: .toNearestOrAwayFromZero)
    }
}
