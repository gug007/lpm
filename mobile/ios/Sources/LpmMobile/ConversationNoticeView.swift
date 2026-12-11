import SwiftUI

/// What happened to the conversation itself. A failed request is a card that says
/// the turn stopped, or that it goes on once the plan's limit resets; a stop is a
/// quiet line, or a recap of where the turn had got to when it had to-dos or edits;
/// after a compaction the agent no longer sees what's above, which a band says. Under
/// the last entry, with the agent idle, each offers the next step.
struct ConversationNoticeView: View {
    @Environment(AppModel.self) private var model
    /// What the agent is told to pick up where it left off.
    static let carryOn = "continue"

    let text: String
    let kind: ConversationNoticeKind?
    /// How long the stopped turn ran, in seconds.
    let after: Int?
    /// It's the last entry and the agent is idle.
    let next: Bool
    /// On a failed request a plan's limit stopped: the agent went on by itself once it reset.
    var resumed = false
    let actions: ConversationRowActions
    /// The context meter, on the newest compacted notice.
    var meter: ConversationMeter?
    /// Where a stopped turn had got to, said in place of the line.
    var recap: ConversationStopRecap?
    @State private var notSent = false

    var body: some View {
        Group {
            switch kind {
            case .compacted?: ConversationCompacted(meter: meter)
            case .error?: error
            case .interrupted?: stopped
            case .background?, nil:
                Text(text)
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 2)
            }
        }
        .alert("Couldn't send it", isPresented: $notSent) {
            Button("OK", role: .cancel) {}
        } message: {
            Text("Try from the terminal.")
        }
    }

    @ViewBuilder
    private var error: some View {
        Group {
            if resumed {
                limitWait(when: nil)
            } else if limited, case .limit(let when) = model.conversations.list(actions.source.key).held {
                limitWait(when: when)
            } else {
                failed
            }
        }
        .task(id: next) { if limited { model.readLimitAccounts() } }
    }

    private func limitWait(when: String?) -> some View {
        ConversationLimitWait(text: text, when: when, move: when == nil ? nil : limitMove,
                              terminal: actions.source.terminal, onShowTerminal: actions.onShowTerminal)
    }

    private var failed: some View {
        VStack(alignment: .leading, spacing: 6) {
            Label("The request failed and the turn stopped", systemImage: "exclamationmark.triangle.fill")
                .font(.subheadline.weight(.semibold))
                .labelStyle(ColoredIconLabel(color: .red))
            Text(text)
                .font(.footnote)
                .foregroundStyle(.secondary)
                .textSelection(.enabled)
            if let move = limitMove {
                ConversationLimitActions(move: move, instead: .init(label: "Try Again", run: carryOn),
                                         onShowTerminal: actions.onShowTerminal)
                    .padding(.top, 4)
            } else if next {
                HStack(spacing: 12) {
                    Button("Try Again", action: carryOn)
                        .buttonStyle(.bordered)
                        .buttonBorderShape(.capsule)
                        .controlSize(.small)
                    Button("Show Terminal", action: actions.onShowTerminal)
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(.secondary)
                }
                .padding(.top, 4)
            }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.red.opacity(0.07), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
        .overlay(alignment: .leading) {
            Rectangle().fill(Color.red).frame(width: 2).accessibilityHidden(true)
        }
        .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
    }

    /// Under the last entry, a failed request that reads as a usage limit.
    private var limited: Bool { next && ConversationLimit.reads(text) }

    /// Where the tab can carry on after that limit, which the card offers instead of
    /// trying again.
    private var limitMove: ConversationLimitMove? {
        limited ? model.limitMove(actions.source) : nil
    }

    @ViewBuilder
    private var stopped: some View {
        let said = "You stopped \(actions.agent)" + (after.map { " after \(formatDuration($0))" } ?? "")
        if let recap {
            ConversationStopRecapCard(recap: recap, said: said, next: next, onContinue: carryOn,
                                      onRewind: actions.onRewind, source: actions.source)
        } else {
            HStack(spacing: 8) {
                Text(said)
                    .foregroundStyle(.secondary)
                if next {
                    Button("Continue", action: carryOn)
                        .fontWeight(.semibold)
                }
            }
            .font(.footnote)
            .frame(maxWidth: .infinity)
            .padding(.vertical, 2)
        }
    }

    private func carryOn() {
        if !actions.onSend(Self.carryOn) { notSent = true }
    }
}

struct ColoredIconLabel: LabelStyle {
    let color: Color

    func makeBody(configuration: Configuration) -> some View {
        HStack(spacing: 8) {
            configuration.icon.foregroundStyle(color).accessibilityHidden(true)
            configuration.title
        }
    }
}
