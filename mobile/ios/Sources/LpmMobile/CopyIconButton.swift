import SwiftUI

/// Copies `text` from an icon that turns to a checkmark. The checkmark is the only
/// confirmation the copy landed, so it holds long enough to be read after the thumb
/// lifts.
struct CopyIconButton: View {
    let text: String
    /// What it's called until the copy lands.
    let label: String
    var size = CGSize(width: 44, height: 44)
    var alignment: Alignment = .center
    var font: Font = .footnote
    var copiedTint: Color = .green
    @State private var copied = false

    var body: some View {
        Button {
            UIPasteboard.general.string = text
            Haptics.tap()
            copied = true
        } label: {
            Image(systemName: copied ? "checkmark" : "doc.on.doc")
                .font(font)
                .foregroundStyle(copied ? copiedTint : Color.secondary)
                .frame(width: size.width, height: size.height, alignment: alignment)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(copied ? "Copied" : label)
        .task(id: copied) {
            guard copied else { return }
            try? await Task.sleep(for: .seconds(1.5))
            copied = false
        }
    }
}
