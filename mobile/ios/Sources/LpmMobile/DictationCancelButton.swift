import SwiftUI

/// The × that drops the take, or its notice. A long take is work, so throwing it away
/// asks first; the take goes on meanwhile, as on the desktop.
struct DictationCancelButton: View {
    let store: DictationStore
    let color: Color
    let label: String
    let action: () -> Void

    @State private var asking = false
    /// How long the take was when it was asked.
    @State private var length: TimeInterval = 0

    var body: some View {
        Button {
            length = store.takeLength
            if length > DictationStore.longTake { asking = true } else { action() }
        } label: {
            Image(systemName: "xmark")
                .font(.system(size: 16, weight: .medium))
                .foregroundStyle(color)
                .frame(width: 36, height: 36)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(label)
        .confirmationDialog("Discard \(DictationClock.text(length)) of dictation?", isPresented: $asking,
                            titleVisibility: .visible) {
            Button("Discard", role: .destructive, action: action)
            Button("Keep recording", role: .cancel) {}
        }
    }
}
