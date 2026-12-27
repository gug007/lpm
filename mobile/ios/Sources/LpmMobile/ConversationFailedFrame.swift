import SwiftUI

/// The card of a turn that ended before it was done, its edge and ground in `tone`.
struct ConversationFailedFrame: ViewModifier {
    let tone: Color

    func body(content: Content) -> some View {
        content
            .padding(.horizontal, 12)
            .padding(.vertical, 10)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(tone.opacity(0.07), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
            .overlay(alignment: .leading) {
                Rectangle().fill(tone).frame(width: 2).accessibilityHidden(true)
            }
            .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
    }
}
