import SwiftUI

/// The mini player at the foot of a screen while it reads, just above the composer
/// and within the thumb's reach; the band under it takes the screen's own
/// `background` so the conversation doesn't show through around the capsule. Over it,
/// once the reader has scrolled away, "Back to reading" brings the sentence back into
/// view. Also opens the full player and raises "Couldn't read aloud".
struct SpeechBarInset: ViewModifier {
    let store: SpeechStore
    let background: Color
    @State private var playerOpen = false

    func body(content: Content) -> some View {
        content
            .safeAreaInset(edge: .bottom, spacing: 0) {
                if store.isActive {
                    VStack(spacing: 8) {
                        if !store.follow.isOn {
                            backToReading
                                .transition(.opacity.combined(with: .scale(scale: 0.85)))
                        }
                        SpeechBar(store: store) { playerOpen = true }
                            .padding(.horizontal, 12)
                            .padding(.top, 6)
                            .padding(.bottom, 8)
                            .background(background)
                    }
                    .transition(.move(edge: .bottom).combined(with: .opacity))
                }
            }
            .animation(.easeOut(duration: 0.2), value: store.isActive)
            .animation(.easeOut(duration: 0.15), value: store.follow.isOn)
            .sheet(isPresented: $playerOpen) {
                SpeechPlayerSheet(store: store)
            }
            .onChange(of: store.isActive) { _, active in
                if !active { playerOpen = false }
            }
            .alert("Couldn't read aloud", isPresented: Binding(
                get: { store.speechError != nil },
                set: { if !$0 { store.speechError = nil } }
            )) {
                Button("OK", role: .cancel) { store.speechError = nil }
            } message: {
                Text(store.speechError ?? "")
            }
    }

    private var backToReading: some View {
        Button {
            Haptics.tap()
            store.follow.back()
        } label: {
            Label("Back to reading", systemImage: "scope")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(Color.accentColor)
                .padding(.horizontal, 14)
                .frame(height: 34)
                .background(.regularMaterial, in: Capsule())
                .overlay(Capsule().strokeBorder(Color.primary.opacity(0.08)))
                .shadow(color: .black.opacity(0.15), radius: 8, y: 3)
                .contentShape(Capsule())
        }
        .buttonStyle(.plain)
    }
}
