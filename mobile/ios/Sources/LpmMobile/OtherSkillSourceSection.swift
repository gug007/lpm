import SwiftUI

/// Where a global skill not made in lpm came from, with Update when its source has
/// a newer version.
struct OtherSkillSourceSection: View {
    let source: LpmSkillSource
    let updating: Bool
    let update: () -> Void

    var body: some View {
        Section {
            HStack(spacing: 8) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(source.kindTitle)
                    Text(source.label)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                        .textSelection(.enabled)
                }
                Spacer(minLength: 8)
                if source.updateAvailable {
                    SkillUpdateBadge()
                }
            }
            if source.updateAvailable {
                Button(updating ? "Updating…" : "Update", action: update)
                    .disabled(updating)
            }
        } header: {
            Text("Source")
        } footer: {
            if let problem = source.problem {
                Text(problem)
            }
        }
    }
}
