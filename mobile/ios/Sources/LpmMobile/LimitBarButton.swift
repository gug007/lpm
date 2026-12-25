import SwiftUI

/// One way on from the limit bar, the width of it: filled for the main one, plain for
/// one beside it.
struct LimitBarButton: View {
    let title: LocalizedStringKey
    var plain = false
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(title)
                .font(.subheadline.weight(.semibold))
                .frame(maxWidth: .infinity)
                .padding(.vertical, 9)
                .background(Color.primary.opacity(plain ? 0.08 : 1), in: RoundedRectangle(cornerRadius: 10))
                .foregroundStyle(plain ? Color.primary : Color(.systemBackground))
        }
        .buttonStyle(.plain)
    }
}
