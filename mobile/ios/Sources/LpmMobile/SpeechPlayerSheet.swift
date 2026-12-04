import SwiftUI

/// The full player, opened from the mini player: the sentence being read, the
/// timeline with a mark where each sentence starts, the skips (15 seconds through a
/// clip, a sentence with the phone's voice), and speed.
struct SpeechPlayerSheet: View {
    let store: SpeechStore

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            VStack(alignment: .leading, spacing: 2) {
                Text(store.displayTitle)
                    .font(.title3.weight(.bold))
                if !store.subtitle.isEmpty {
                    Text(store.subtitle)
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                }
            }
            .lineLimit(1)
            nowReading
            SpeechTimeline(store: store)
            transport
            speed
        }
        .padding(.horizontal, 20)
        .padding(.top, 24)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .presentationDetents([.medium, .large])
        .presentationDragIndicator(.visible)
    }

    private var nowReading: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("Now reading")
                .font(.caption.weight(.semibold))
                .foregroundStyle(.secondary)
            Text(store.nowSaying)
                .font(.body)
                .lineLimit(4)
                .frame(maxWidth: .infinity, alignment: .leading)
                .contentTransition(.opacity)
                .animation(.easeOut(duration: 0.2), value: store.segment)
        }
        .padding(14)
        .background(Color.accentColor.opacity(0.08), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .accessibilityElement(children: .combine)
    }

    private var transport: some View {
        HStack(spacing: 36) {
            skipButton(forward: false)
            SpeechPlayPauseButton(store: store, diameter: 64, glyph: 26)
            skipButton(forward: true)
        }
        .frame(maxWidth: .infinity)
    }

    private func skipButton(forward: Bool) -> some View {
        let seekable = store.canSeek
        let image = seekable ? (forward ? "goforward.15" : "gobackward.15") : (forward ? "forward.end.fill" : "backward.end.fill")
        let label = seekable ? (forward ? "Forward 15 seconds" : "Back 15 seconds") : (forward ? "Next sentence" : "Previous sentence")
        return SpeechTransportButton(systemImage: image, size: seekable ? 26 : 22, label: label, tint: .primary) {
            store.skip(forward ? 1 : -1)
        }
        .disabled(store.isLoading)
    }

    private var speed: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Speed")
                .font(.caption)
                .foregroundStyle(.secondary)
            Picker("Speed", selection: store.rateBinding) {
                ForEach(SpeechPrefs.rates, id: \.self) { rate in
                    Text(SpeechPrefs.rateLabel(rate)).tag(rate)
                }
            }
            .pickerStyle(.segmented)
        }
    }
}

/// The full player's timeline and times, a view of its own so the clock's ticks
/// redraw only it, not the whole sheet.
private struct SpeechTimeline: View {
    let store: SpeechStore

    var body: some View {
        VStack(spacing: 4) {
            SpeechScrubber(progress: store.progress, seekable: store.canSeek, marks: store.segmentStarts) { ratio in
                store.seek(to: ratio * store.duration)
            }
            HStack {
                Text(store.elapsedText)
                Spacer(minLength: 0)
                Text(store.trailingText)
            }
            .font(.caption.monospacedDigit())
            .foregroundStyle(.secondary)
        }
    }
}
