import SwiftUI

/// Whether a screen is on the plain background rather than the grouped one, which its end
/// fades into under the bottom bar. The screens of a stack all report here, the first
/// screen first, so the last to say is the one on top.
struct PlainGroundKey: PreferenceKey {
    static let defaultValue: Bool? = nil
    static func reduce(value: inout Bool?, nextValue: () -> Bool?) { value = nextValue() ?? value }
}

extension View {
    /// A grouped screen says `false` when a plain one leads to it.
    func onPlainGround(_ plain: Bool = true) -> some View { preference(key: PlainGroundKey.self, value: plain) }
}
