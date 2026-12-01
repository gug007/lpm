import SwiftUI

/// "Update available" on a skill whose source has a newer version.
struct SkillUpdateBadge: View {
    var body: some View {
        Text("Update available")
            .font(.caption2.weight(.semibold))
            .foregroundStyle(Color.accentColor)
            .lineLimit(1)
            .padding(.horizontal, 6)
            .padding(.vertical, 2)
            .background(Color.accentColor.opacity(0.15), in: Capsule())
    }
}
