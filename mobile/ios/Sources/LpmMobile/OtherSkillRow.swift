import SwiftUI

/// A skill not made in lpm in a list: `/name` over what it does, marked when its
/// source has a newer version.
struct OtherSkillRow: View {
    let skill: OtherSkill
    var updateAvailable = false

    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text("/\(skill.name)")
                    .font(.system(.subheadline, design: .monospaced).weight(.semibold))
                if updateAvailable {
                    SkillUpdateBadge()
                }
            }
            if !skill.description.isEmpty {
                Text(skill.description)
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .lineLimit(2)
            }
        }
        .padding(.vertical, 2)
    }
}
