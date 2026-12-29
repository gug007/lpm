import SwiftUI

/// What an expanded usage row shows: the card the desktop opens on hover, and on
/// a project's screen a button that switches the project to the row's account —
/// the desktop's "Switch to …" on a right-click.
struct UsageRowDetail: View {
    @Environment(AppModel.self) private var model
    let row: UsageRow
    let inUse: ClaudeInUse?
    let switchTarget: String?
    let now: Double
    let macNow: Double
    let onSwitch: ((String) -> Void)?

    private var footer: [String] {
        [row.signedOut ? "Signed out. Sign in on your Mac, in Settings › Accounts & usage." : nil,
         row.account.flatMap { inUse?.note(for: $0) }, row.spentLine].compactMap { $0 }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if let switchTarget, let onSwitch, let project = inUse?.project {
                switchButton(switchTarget, project: project, action: onSwitch)
            }
            if let data = row.data {
                UsageProviderCardView(data: data, now: now, macNow: macNow,
                                      title: row.label, subtitle: row.subtitle, plan: row.plan,
                                      footer: footer, fill: Color(.tertiarySystemGroupedBackground),
                                      fiveHourFirst: row.windowShort == "5h")
            } else {
                waiting
            }
        }
    }

    private func switchButton(_ account: String, project: Project,
                              action: @escaping (String) -> Void) -> some View {
        let current = inUse?.current == account
        let pinned = current && inUse?.pinned == true
        return Button { action(account) } label: {
            HStack(spacing: 10) {
                Image(systemName: current ? "checkmark.circle.fill" : "arrow.left.arrow.right.circle")
                    .font(.title3)
                VStack(alignment: .leading, spacing: 1) {
                    Text(pinned ? "Using \(row.label)"
                         : current ? "Always use \(row.label)" : "Switch to \(row.label)")
                        .font(.subheadline.weight(.semibold))
                    Text(pinned ? "New sessions in \(project.label) always use it"
                         : current ? "New sessions in \(project.label) use it now"
                         : "New sessions in \(project.label)")
                        .font(.caption)
                        .opacity(0.8)
                }
                Spacer(minLength: 0)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.vertical, 4)
        }
        .buttonStyle(.bordered)
        .buttonBorderShape(.roundedRectangle(radius: 14))
        .tint(current ? .secondary : .accentColor)
        .disabled(pinned)
    }

    /// Why there are no limits to show: the Mac reads Claude's only once that is
    /// turned on there. A signed-out account's footer says it all.
    private var noReading: [String] {
        if row.signedOut { return [] }
        if row.provider == "claude", model.usage.snapshot?.claudeEnabled == false {
            return ["Claude's 5-hour and weekly limits are off.",
                    "Turn on Read Claude usage in lpm on your Mac, in Settings › Accounts & usage."]
        }
        return ["Limits show after its next reply."]
    }

    /// A row with nothing but the day's spend, or an account that hasn't run
    /// yet, has no windows to draw — the desktop's plain tooltip.
    private var waiting: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(row.label)
                .font(.subheadline.weight(.semibold))
            if let subtitle = row.subtitle {
                Text(subtitle)
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
            ForEach(footer, id: \.self) { line in
                Text(line)
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .monospacedDigit()
            }
            ForEach(noReading, id: \.self) { line in
                Text(line)
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .background(Color(.tertiarySystemGroupedBackground),
                    in: RoundedRectangle(cornerRadius: 20, style: .continuous))
    }
}
