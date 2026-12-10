import SwiftUI

/// A quote's bar down its leading edge, the words set in from it.
struct MarkdownQuoteBar: ViewModifier {
    func body(content: Content) -> some View {
        content
            .padding(.leading, 13)
            .overlay(alignment: .leading) {
                RoundedRectangle(cornerRadius: 1.5, style: .continuous)
                    .fill(Color.secondary.opacity(0.45))
                    .frame(width: 3)
            }
    }
}
