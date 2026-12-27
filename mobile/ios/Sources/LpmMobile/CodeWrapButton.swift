import SwiftUI

/// Wraps long lines of code, in every code block and diff of the chat at once.
struct CodeWrapButton: View {
    static let key = "codeBlock.wrap"

    var height: CGFloat = 28
    @AppStorage(Self.key) private var wraps = false

    var body: some View {
        Button("Wrap") {
            Haptics.tap()
            wraps.toggle()
        }
        .buttonStyle(.plain)
        .font(.caption.weight(.medium))
        .foregroundStyle(wraps ? Color.accentColor : Color.secondary)
        .padding(.horizontal, 6)
        .frame(minHeight: height)
        .contentShape(Rectangle())
        .accessibilityAddTraits(wraps ? .isSelected : [])
    }
}
