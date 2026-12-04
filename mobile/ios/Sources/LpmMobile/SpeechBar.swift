import SwiftUI

/// Read aloud's mini player, docked over the composer while a message is read, where
/// the thumb already is: play and pause, what's read and where the voice is, speed
/// and stop. The middle opens the full player with the timeline and the skips; a
/// line along the bottom fills as it reads.
struct SpeechBar: View {
    let store: SpeechStore
    let onOpen: () -> Void

    var body: some View {
        HStack(spacing: 0) {
            SpeechPlayPauseButton(store: store)
            Button(action: onOpen) {
                VStack(alignment: .leading, spacing: 1) {
                    Text(store.displayTitle)
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(.primary)
                    Text(store.placeText)
                        .font(.caption.monospacedDigit())
                        .foregroundStyle(.secondary)
                }
                .lineLimit(1)
                .padding(.horizontal, 8)
                .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Open player")
            .accessibilityValue("\(store.title), \(store.placeText)")
            rateMenu
            SpeechTransportButton(systemImage: "xmark", size: 15, label: "Stop reading", tint: .secondary) {
                store.stop()
            }
        }
        .padding(.leading, 8)
        .padding(.trailing, 4)
        .frame(height: 56)
        .background(.regularMaterial, in: shape)
        .overlay(alignment: .bottom) {
            SpeechProgressLine(progress: store.progress, loading: store.isLoading)
                .padding(.horizontal, 18)
        }
        .clipShape(shape)
        .overlay(shape.strokeBorder(Color.primary.opacity(0.08)))
        .shadow(color: .black.opacity(0.12), radius: 10, y: 3)
    }

    private var shape: RoundedRectangle { RoundedRectangle(cornerRadius: 20, style: .continuous) }

    private var rateMenu: some View {
        Menu {
            Picker("Speed", selection: store.rateBinding) {
                ForEach(SpeechPrefs.rates, id: \.self) { rate in
                    Text(SpeechPrefs.rateLabel(rate)).tag(rate)
                }
            }
        } label: {
            Text(SpeechPrefs.rateLabel(store.rate))
                .font(.footnote.weight(.semibold).monospacedDigit())
                .foregroundStyle(.primary)
                .frame(width: 44, height: 30)
                .background(Color.primary.opacity(0.07), in: Capsule())
                .frame(width: 48, height: 44)
                .contentShape(Rectangle())
        }
        .accessibilityLabel("Speed")
        .accessibilityValue(SpeechPrefs.rateLabel(store.rate))
    }
}

/// How far through the reading is, a hairline along the mini player's bottom; while
/// the Mac renders, a stretch of it runs across instead.
private struct SpeechProgressLine: View {
    let progress: Double
    let loading: Bool
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        GeometryReader { geo in
            let width = geo.size.width
            ZStack(alignment: .leading) {
                Capsule().fill(Color.primary.opacity(0.08))
                if loading {
                    TimelineView(.animation(paused: reduceMotion)) { context in
                        let phase = context.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 1.2) / 1.2
                        Capsule()
                            .fill(Color.accentColor.opacity(0.6))
                            .frame(width: width * 0.3)
                            .offset(x: width * 1.3 * phase - width * 0.3)
                    }
                } else {
                    Capsule().fill(Color.accentColor).frame(width: width * min(max(progress, 0), 1))
                }
            }
            .clipShape(Capsule())
        }
        .frame(height: 2.5)
        .accessibilityHidden(true)
    }
}
