import SwiftUI

/// The floating bar over the tabs. It goes while the keyboard is up and when the screen on
/// top has the bottom edge for itself, and `rooms` keeps the others clear of it.
@available(iOS 26.0, *)
struct HomeFloatingBar: ViewModifier {
    @Environment(AppModel.self) private var model
    @Binding var place: HomePlace
    let covered: Set<HomeTab>
    /// The tabs whose screen on top is on the plain background, not the grouped one.
    let plain: Set<HomeTab>
    let rooms: [HomeTab: HomeBarRoom]
    @StateObject private var keyboard = KeyboardObserver()
    @State private var homeIndicator: CGFloat = 34
    /// The home indicator's room, or the keyboard's while that's up.
    @State private var bottomInset: CGFloat = 34

    private var hidden: Bool { covered.contains(place.tab) || keyboard.isShown }

    /// From the bottom of the display: beside the home indicator, as the system's bar is.
    private var lift: CGFloat { homeIndicator > 0 ? 22 : 8 }

    /// Above the home indicator.
    private var room: CGFloat { HomeTabBar.height + lift - homeIndicator + 6 }

    func body(content: Content) -> some View {
        content
            .onGeometryChange(for: CGFloat.self) { $0.safeAreaInsets.bottom } action: {
                bottomInset = $0
                if !keyboard.isShown { homeIndicator = $0 }
            }
            .onChange(of: keyboard.isShown) { _, shown in if !shown { homeIndicator = bottomInset } }
            .onChange(of: room, initial: true) { _, _ in keepRoom() }
            .onChange(of: covered) { _, _ in keepRoom() }
            .overlay(alignment: .bottom) {
                ZStack(alignment: .bottom) {
                    if !hidden {
                        HomeBarFade(height: HomeTabBar.height + lift + 28,
                                    ground: Color(plain.contains(place.tab) ? .systemBackground : .systemGroupedBackground))
                            .transition(.opacity)
                        // Other tabs get a new bar: accessibility misses those a UITabBar gains later.
                        HomeTabBar(tabs: model.homeTabs, selected: place.tab, select: select)
                            .id(model.homeTabs)
                            .padding(.bottom, lift)
                            .transition(.move(edge: .bottom).combined(with: .opacity))
                    }
                }
                .animation(.easeOut(duration: 0.2), value: hidden)
                .ignoresSafeArea(.all, edges: .bottom)
            }
    }

    private func select(_ tab: HomeTab) {
        if tab == place.tab { rooms[tab]?.tapAgain() } else { place.select(tab) }
    }

    private func keepRoom() {
        for (tab, kept) in rooms { kept.bottom = covered.contains(tab) ? 0 : room }
    }
}

/// The end of the screen under the bar: rows soften on their way down, with enough of them
/// left for its glass to bend.
private struct HomeBarFade: View {
    let height: CGFloat
    let ground: Color

    var body: some View {
        LinearGradient(stops: [.init(color: ground.opacity(0), location: 0),
                               .init(color: ground.opacity(0.35), location: 0.5),
                               .init(color: ground.opacity(0.85), location: 1)],
                       startPoint: .top, endPoint: .bottom)
            .frame(height: height)
            .allowsHitTesting(false)
            .accessibilityHidden(true)
    }
}
