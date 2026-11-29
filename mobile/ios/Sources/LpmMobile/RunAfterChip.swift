import SwiftUI

/// What a button wears while it waits to run: "after CI", in amber.
struct RunAfterChip: View {
    let chip: String

    static let tint = ActionTint("amber")
    static var amber: Color { tint?.text ?? .orange }
    static var wash: Color { (tint?.accent ?? .orange).opacity(0.16) }

    var body: some View {
        HStack(spacing: 3) {
            Image(systemName: "clock")
                .font(.system(size: 10, weight: .semibold))
            Text(chip)
                .font(.system(size: 11, weight: .medium))
        }
        .foregroundStyle(Self.amber)
        .padding(.horizontal, 6)
        .padding(.vertical, 2)
        .background(Self.wash, in: RoundedRectangle(cornerRadius: 5, style: .continuous))
        .accessibilityElement(children: .combine)
    }
}
