import SwiftUI

/// Under an agent that stopped on a problem: what it says went wrong, and the way to
/// have it go on from here. Trying again on an account at its limit only fails again,
/// so that offers the reset, another account or model instead — the desktop sidebar's
/// SidebarAgentProblem.
struct AgentProblemCard: View {
    @Environment(AppModel.self) private var model
    let project: String
    let terminal: String
    let row: ProjectAgentRow

    private var store: AgentProblemStore { model.agentProblems }
    private var tab: TerminalInfo? { model.terminals[project]?.first { $0.id == terminal } }
    private var tone: Color { row.limit == nil ? .red : AgentLimit.tint }

    var body: some View {
        let text = store.text(terminal: terminal) ?? row.limit?.headline
        let tellable = tab?.agentRunning == true && store.canTryAgain
        // Holds its place while empty: the task under it reads the text it waits for.
        VStack(spacing: 0) {
            if text != nil || tellable {
                VStack(alignment: .leading, spacing: 8) {
                    Text(text ?? "The turn stopped on an error")
                        .font(.subheadline.weight(.medium))
                        .lineLimit(4)
                        .fixedSize(horizontal: false, vertical: true)
                    if let tab, tellable {
                        ways(tab)
                    }
                    if let error = store.errors[terminal] {
                        Text(error)
                            .font(.footnote)
                            .foregroundStyle(.red)
                    }
                }
                .padding(10)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(tone.opacity(0.08), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                .overlay {
                    RoundedRectangle(cornerRadius: 12, style: .continuous).strokeBorder(tone.opacity(0.3))
                }
                .accessibilityElement(children: .contain)
                .padding(.horizontal, 10)
                .padding(.bottom, 10)
            }
        }
        .task(id: "\(row.id)|\(row.since ?? 0)") {
            await store.read(project: project, terminal: terminal, since: row.since ?? 0)
        }
    }

    @ViewBuilder
    private func ways(_ tab: TerminalInfo) -> some View {
        if row.limit != nil, let stop = model.limitStop(for: tab) {
            TimelineView(.periodic(from: .now, by: 60)) { context in
                AgentLimitWays(tab: tab, stop: stop, now: context.date.timeIntervalSince1970 * 1000) { tryAgain }
            }
        } else {
            tryAgain
        }
    }

    private var tryAgain: some View {
        Button("Try Again") { store.tryAgain(row, project: project, terminal: terminal) }
            .buttonStyle(.bordered)
            .disabled(store.trying.contains(terminal))
    }
}

/// The ways on from a plan's limit: by itself once it resets, or now on another
/// account or model. With none of them, `otherwise`.
private struct AgentLimitWays<Otherwise: View>: View {
    @Environment(AppModel.self) private var model
    let tab: TerminalInfo
    let stop: LimitStop
    let now: Double
    @ViewBuilder let otherwise: () -> Otherwise

    private var offer: LimitStop.Offer? { model.limitOffer(for: tab, stop) }

    var body: some View {
        if !stop.holds(now: now) || (stop.continues == nil && stop.continueAt == nil && stop.switchTo == nil && offer == nil) {
            otherwise()
        } else {
            VStack(alignment: .leading, spacing: 8) {
                if let continues = stop.continues {
                    LimitContinuesRow(at: continues.at, now: now) { model.cancelContinue(continues) }
                } else if let at = stop.continueAt {
                    Button("Continue \(LimitStop.whenWords(at, now: now))") { model.continueAtReset(tab) }
                }
                if let to = stop.switchTo {
                    Button("Switch to \(to.label)") { model.continueWithModel(tab) }
                }
                if let offer {
                    Button("Continue on \(offer.label)") {
                        model.switchTerminalAccount(tab, to: offer.account, label: offer.label)
                    }
                }
            }
            .buttonStyle(.bordered)
        }
    }
}
