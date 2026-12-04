import SwiftUI

/// The full player's timeline, a gap in the track where each sentence starts. A
/// rendered clip can be scrubbed, so it carries a knob and a track that thickens under
/// the finger; the synthesizer's is the same shape without them, as there is nothing
/// to grab.
struct SpeechScrubber: View {
    let progress: Double
    let seekable: Bool
    /// Where each sentence starts, as a share of the whole.
    var marks: [Double] = []
    let onSeek: (Double) -> Void

    @State private var dragRatio: Double?
    @Environment(\.colorScheme) private var scheme

    private let knob: CGFloat = 14

    var body: some View {
        GeometryReader { geo in
            let width = max(1, geo.size.width)
            let ratio: Double = min(max(dragRatio ?? progress, 0), 1)
            track(width: width, ratio: ratio)
                .frame(height: dragRatio == nil ? 6 : 9)
            .frame(maxHeight: .infinity)
            .overlay(alignment: .leading) {
                if seekable {
                    Circle()
                        .fill(.white)
                        .shadow(color: .black.opacity(0.25), radius: 2, y: 1)
                        .frame(width: knob, height: knob)
                        .offset(x: min(max(0, width * ratio - knob / 2), width - knob))
                }
            }
            .contentShape(Rectangle())
            .gesture(seekable ? scrub(width: width) : nil)
            .animation(.easeOut(duration: 0.15), value: dragRatio == nil)
        }
        .frame(height: 24)
        .accessibilityElement()
        .accessibilityLabel("Playback position")
        .accessibilityValue("\(Int((progress * 100).rounded()))%")
    }

    private func track(width: CGFloat, ratio: Double) -> some View {
        ZStack(alignment: .leading) {
            Capsule().fill(Color.primary.opacity(0.12))
            Capsule().fill(Color.accentColor).frame(width: width * CGFloat(ratio))
            ForEach(Array(marks.dropFirst()), id: \.self) { mark in
                Rectangle()
                    .fill(Color(.systemBackground))
                    .frame(width: 2)
                    .offset(x: width * CGFloat(mark) - 1)
            }
        }
        .clipShape(Capsule())
    }

    /// Tracks the finger live rather than jumping on release, so a scrub can be
    /// aimed. `minimumDistance: 0` makes a plain tap a seek too.
    private func scrub(width: CGFloat) -> some Gesture {
        DragGesture(minimumDistance: 0)
            .onChanged { value in
                if dragRatio == nil { Haptics.tap() }
                dragRatio = ratio(value.location.x, width)
            }
            .onEnded { value in
                onSeek(ratio(value.location.x, width))
                dragRatio = nil
            }
    }

    private func ratio(_ x: CGFloat, _ width: CGFloat) -> Double {
        min(max(0, Double(x / width)), 1)
    }
}
