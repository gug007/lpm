import SwiftUI

/// Above the composer when a Claude tab stopped at a usage limit, as the
/// desktop's bar: which account ran out, when it resets, and the account the
/// conversation can carry on with, moved only on a tap. With no account to
/// offer, another agent can continue it.
struct TerminalLimitStopBar: View {
    @Environment(AppModel.self) private var model
    let term: TerminalInfo
    let stop: LimitStop
    /// The screen's colors: the terminal's dark, or a light conversation's.
    var scheme: ColorScheme = .dark
    var onSpawned: ((TerminalInfo) -> Void)? = nil

    private var tone: Color { ActionTint(stop.kind == "model" ? "amber" : "red")?.accent ?? .red }
    private var offer: LimitStop.Offer? {
        model.canSwitchTabAccounts && term.canSwitchAccount ? stop.offer : nil
    }

    var body: some View {
        TimelineView(.periodic(from: .now, by: 60)) { context in
            let now = context.date.timeIntervalSince1970 * 1000
            if stop.holds(now: now) {
                card(now: now)
            }
        }
    }

    private func card(now: Double) -> some View {
        let reset = stop.reset(now: now)
        return VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top, spacing: 8) {
                Circle().fill(tone).frame(width: 6, height: 6).padding(.top, 6)
                VStack(alignment: .leading, spacing: 3) {
                    (Text(stop.headline).fontWeight(.semibold)
                        + Text(reset.isEmpty ? "" : " · \(reset)").foregroundStyle(Color.primary.opacity(0.6)))
                        .font(.footnote)
                    Text(stop.detail(now: now))
                        .font(.caption)
                        .foregroundStyle(Color.primary.opacity(0.55))
                }
                Spacer(minLength: 0)
                Button { model.dismissLimitStop(term) } label: {
                    Image(systemName: "xmark")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(Color.primary.opacity(0.6))
                        .frame(width: 24, height: 24)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Dismiss")
            }
            if offer == nil {
                agentChoices(model.continueTargets(term))
            }
            if let offer {
                primaryChoice("Continue on \(offer.label)") {
                    model.switchTerminalAccount(term, to: offer.account, label: offer.label)
                }
                .accessibilityIdentifier("limit-stop-continue")
                if let accounts = model.claudeAccounts, accounts.hasAdded {
                    Menu {
                        TabClaudeAccountChoices(term: term, working: false, accounts: accounts)
                    } label: {
                        otherLabel("Other account")
                    }
                }
            }
        }
        .padding(12)
        .background(tone.opacity(0.06), in: RoundedRectangle(cornerRadius: 14))
        .overlay(RoundedRectangle(cornerRadius: 14).strokeBorder(tone.opacity(0.4), lineWidth: 1))
        .padding(.horizontal, 10)
        .padding(.vertical, 8)
        .environment(\.colorScheme, scheme)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("terminal-limit-stop")
    }

    @ViewBuilder
    private func agentChoices(_ agents: [HandoffAgent]) -> some View {
        if let first = agents.first {
            primaryChoice("Continue in \(first.name)") {
                model.continueInAgent(term, agent: first, onSpawn: onSpawned)
            }
            .accessibilityIdentifier("limit-stop-continue-agent")
            let others = agents.dropFirst()
            if !others.isEmpty {
                Menu {
                    ForEach(Array(others), id: \.cli) { agent in
                        Button("Continue in \(agent.name)") { model.continueInAgent(term, agent: agent, onSpawn: onSpawned) }
                    }
                } label: {
                    otherLabel("Other agent")
                }
            }
        }
    }

    private func primaryChoice(_ text: LocalizedStringKey, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(text)
                .font(.subheadline.weight(.semibold))
                .frame(maxWidth: .infinity)
                .padding(.vertical, 9)
                .background(Color.primary, in: RoundedRectangle(cornerRadius: 10))
                .foregroundStyle(Color(.systemBackground))
        }
        .buttonStyle(.plain)
    }

    private func otherLabel(_ text: LocalizedStringKey) -> some View {
        Text(text)
            .font(.footnote)
            .foregroundStyle(Color.primary.opacity(0.7))
            .frame(maxWidth: .infinity)
    }
}
