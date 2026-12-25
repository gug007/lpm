import SwiftUI

extension View {
    /// The card a usage screen shows a message on, in place of its figures.
    func messageCard() -> some View {
        frame(maxWidth: .infinity)
            .padding(.vertical, 32)
            .padding(.horizontal, 20)
            .background(Color(.secondarySystemGroupedBackground),
                        in: RoundedRectangle(cornerRadius: 20, style: .continuous))
    }
}
