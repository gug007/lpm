import SwiftUI

/// A list that keeps what the reader opens in it where they tapped it.
@MainActor
protocol ReaderToggling: AnyObject {
    func toggled(opens: Bool, now: Date)
    func filled(now: Date)
}

/// What a control that opens or shuts something in a chat calls as it does; outside of
/// one it does nothing. The same for as long as the list is, so the controls reading it
/// aren't drawn again.
struct ReaderToggles: Equatable {
    var list: (any ReaderToggling)?

    @MainActor
    func callAsFunction(opens: Bool) { list?.toggled(opens: opens, now: .now) }

    /// Opens or shuts what `open` shows, which the list hears of first.
    @MainActor
    func flip(_ open: Binding<Bool>) {
        self(opens: !open.wrappedValue)
        open.wrappedValue.toggle()
    }

    /// What the reader opened was still to be read, and is here now.
    @MainActor
    func filled() { list?.filled(now: .now) }

    static func == (a: Self, b: Self) -> Bool { a.list === b.list }
}

extension EnvironmentValues {
    @Entry var readerToggles = ReaderToggles()
}

extension View {
    /// Says once that what the reader `opened` is `here`, when it's read only then.
    func fills(_ here: Bool, opened: Bool = true) -> some View {
        modifier(FillsOpened(here: here, opened: opened))
    }
}

private struct FillsOpened: ViewModifier {
    @Environment(\.readerToggles) private var readerToggles
    let here: Bool
    let opened: Bool
    @State private var told = false

    func body(content: Content) -> some View {
        content.onChange(of: here, initial: true) { _, now in
            guard now, !told else { return }
            told = true
            if opened { readerToggles.filled() }
        }
    }
}
