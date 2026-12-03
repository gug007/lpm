import SwiftUI

/// The reader under a screen's navigation bar while it speaks, not over the composer:
/// it stays put while the conversation scrolls, and the reply field keeps the thumb
/// zone. The band takes the screen's own `background` so scrolled text doesn't show
/// through around the capsule. Also raises "Couldn't read aloud".
struct SpeechBarInset: ViewModifier {
    let store: SpeechStore
    let background: Color

    func body(content: Content) -> some View {
        content
            .safeAreaInset(edge: .top, spacing: 0) {
                if store.isActive {
                    SpeechBar(store: store)
                        .padding(.horizontal, 12)
                        .padding(.top, 4)
                        .padding(.bottom, 8)
                        .background(background)
                        .transition(.move(edge: .top).combined(with: .opacity))
                }
            }
            .animation(.easeOut(duration: 0.2), value: store.isActive)
            .alert("Couldn't read aloud", isPresented: Binding(
                get: { store.speechError != nil },
                set: { if !$0 { store.speechError = nil } }
            )) {
                Button("OK", role: .cancel) { store.speechError = nil }
            } message: {
                Text(store.speechError ?? "")
            }
    }
}
