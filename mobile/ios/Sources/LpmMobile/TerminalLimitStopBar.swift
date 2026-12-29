import SwiftUI

/// Above the composer when a Claude tab stopped at a usage limit, as the
/// desktop's bar: which account ran out, when it resets, and the account the
/// conversation can carry on with, moved only on a tap. With no account to
/// offer, Claude can continue by itself at the reset, or another agent now;
/// where only one model ran out, another model can.
struct TerminalLimitStopBar: View {
    @Environment(AppModel.self) private var model
    let term: TerminalInfo
    let stop: LimitStop
    /// The screen's colors: the terminal's dark, or a light conversation's.
    var scheme: ColorScheme = .dark
    var onSpawned: ((TerminalInfo) -> Void)? = nil

    private var tone: Color { ActionTint(stop.kind == "model" ? "amber" : "red")?.accent ?? .red }
    private var offer: LimitStop.Offer? { model.limitOffer(for: term, stop) }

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
            if let to = stop.switchTo {
                LimitModelButton(to: to) { model.continueWithModel(term) }
            }
            if let continues = stop.continues {
                LimitContinuesRow(at: continues.at, now: now) { model.cancelContinue(continues) }
                LimitAwakeNote(continues: continues, now: now)
            }
            let at = stop.continuesAt(moves: offer != nil)
            if let at {
                LimitBarButton(title: "Continue \(LimitStop.whenWords(at, now: now))") { model.continueAtReset(term) }
                if let alike = stop.alike {
                    LimitBarButton(title: "All \(alike) agents", plain: true) { model.continueAtReset(term, all: true) }
                }
            }
            if offer == nil {
                agentChoices(model.continueTargets(term), beside: at != nil || stop.continues != nil)
            }
            if let offer {
                LimitBarButton(title: "Continue on \(offer.label)") {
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

    /// The first agent is a button of its own, plain `beside` the reset's; a model that
    /// can take over leaves them all to the menu.
    @ViewBuilder
    private func agentChoices(_ agents: [HandoffAgent], beside: Bool) -> some View {
        let first = stop.switchTo == nil ? agents.first : nil
        if let first {
            LimitBarButton(title: "Continue in \(first.name)", plain: beside) {
                model.continueInAgent(term, agent: first, onSpawn: onSpawned)
            }
            .accessibilityIdentifier("limit-stop-continue-agent")
        }
        let others = agents.filter { $0 != first }
        if !others.isEmpty {
            Menu {
                ForEach(others, id: \.cli) { agent in
                    Button("Continue in \(agent.name)") { model.continueInAgent(term, agent: agent, onSpawn: onSpawned) }
                }
            } label: {
                otherLabel("Other agent")
            }
        }
    }

    private func otherLabel(_ text: LocalizedStringKey) -> some View {
        Text(text)
            .font(.footnote)
            .foregroundStyle(Color.primary.opacity(0.7))
            .frame(maxWidth: .infinity)
    }
}
