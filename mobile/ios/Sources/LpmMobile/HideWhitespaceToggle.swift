import SwiftUI

/// A diff menu's "Hide Whitespace": lines that only moved sideways show as unchanged, in
/// every diff and at the next start.
struct HideWhitespaceToggle: View {
    @AppStorage(DiffWhitespace.hiddenKey) private var hidden = false

    var body: some View {
        Toggle(isOn: $hidden) {
            Label("Hide Whitespace", systemImage: "paragraphsign")
        }
    }
}
