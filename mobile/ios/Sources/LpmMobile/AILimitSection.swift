import SwiftUI

/// In a sheet whose AI run stopped at its Claude account's limit, as the
/// desktop's strip: which account ran out and when it resets, one button for
/// the way on, and the Mac's other accounts and agents behind Other. Nothing is
/// sent until a tap.
struct AILimitSection: View {
    @Environment(AppModel.self) private var model
    let reply: AILimitReply
    /// The project the run is for.
    let projectName: String
    var verb = "Generate"
    let busy: Bool
    let retry: (AIRetry) -> Void
    let dismiss: () -> Void

    private var stop: LimitStop { reply.stop }
    private var tone: Color { ActionTint(stop.kind == "model" ? "amber" : "red")?.accent ?? .red }
    private var pinned: Bool {
        guard let project = model.projects.first(where: { $0.name == projectName }) else { return false }
        let own = project.claude
        if own.account != nil { return true }
        return own.followsParent && model.parentProject(of: project)?.claude.account != nil
    }
    /// The accounts Other offers: only while switching is on, never for a hold.
    /// After another agent's limit, they run it on Claude Code.
    private var accounts: ClaudeAccounts? {
        let onClaude = stop.agent != nil && reply.agents.contains("claude")
        guard let accounts = model.claudeAccounts, accounts.hasAdded, accounts.switching.active,
              stop.offer != nil || stop.kind == "model" || onClaude else { return nil }
        return accounts
    }

    var body: some View {
        Section {
            TimelineView(.periodic(from: .now, by: 60)) { context in
                card(now: context.date.timeIntervalSince1970 * 1000)
            }
            .listRowBackground(tone.opacity(0.08))
        }
        .task { model.loadClaudeAccounts() }
    }

    private func card(now: Double) -> some View {
        let reset = stop.reset(now: now)
        let primary = reply.primary(verb: verb, pinned: pinned)
        let agents = primary?.retry.agent == nil ? reply.agents : Array(reply.agents.dropFirst())
        return VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .top, spacing: 10) {
                Image(systemName: stop.kind == "hold" ? "pause.circle" : "gauge.with.dots.needle.67percent")
                    .foregroundStyle(tone)
                    .frame(width: 22)
                VStack(alignment: .leading, spacing: 3) {
                    (Text(stop.headline).fontWeight(.semibold)
                        + Text(reset.isEmpty ? "" : " · \(reset)").foregroundStyle(.secondary))
                        .font(.subheadline)
                    Text(reply.detail(now: now, pinned: pinned))
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
                Spacer(minLength: 0)
                Button(action: dismiss) {
                    Image(systemName: "xmark")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.secondary)
                        .frame(width: 24, height: 24)
                }
                .buttonStyle(.borderless)
                .accessibilityLabel("Dismiss")
            }
            HStack(spacing: 8) {
                if let primary {
                    Button(primary.label) { retry(primary.retry) }
                        .buttonStyle(.borderedProminent)
                        .accessibilityIdentifier("ai-limit-retry")
                }
                if accounts != nil || !agents.isEmpty {
                    Menu {
                        otherChoices(agents: agents)
                    } label: {
                        Label(accounts != nil && stop.agent == nil ? "Other account" : "Other AI",
                              systemImage: "chevron.down")
                    }
                    .buttonStyle(.bordered)
                }
            }
            .controlSize(.small)
            .disabled(busy)
        }
        .padding(.vertical, 4)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("ai-limit")
    }

    @ViewBuilder
    private func otherChoices(agents: [String]) -> some View {
        if let accounts {
            Section(stop.agent == nil ? "\(verb) on" : "\(verb) with Claude Code on") {
                ForEach(accounts.accounts, id: \.id) { account in
                    let label = accounts.label(account.id)
                    Button {
                        retry(AIRetry(account: account.id, agent: stop.agent == nil ? nil : "claude", by: label))
                    } label: {
                        ClaudeChoiceLabel(title: label, subtitle: nil, on: false, limit: model.limit(of: account))
                    }
                    .disabled(account.id == stop.account || !account.signedIn)
                }
            }
        }
        if !agents.isEmpty {
            Section("Or write it with") {
                ForEach(agents, id: \.self) { agent in
                    let name = AIRetry.agentName(agent)
                    Button(name) { retry(AIRetry(agent: agent, by: name)) }
                }
            }
        }
    }
}
