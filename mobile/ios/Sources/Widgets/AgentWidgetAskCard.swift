import AppIntents
import SwiftUI
import WidgetKit

/// What an agent asks, with its answers as buttons: the app's question card
/// (AgentAskCard.swift) on the widget's dark ground. A permission prompt's Deny and
/// Allow stand side by side, as in the Live Activity, its "Don't ask again" under them.
struct AgentWidgetAskCard: View {
    let item: AgentWidgetItem
    let ask: AgentWidgetAsk
    let locked: Bool
    let compact: Bool

    private static let shownOptions = 4

    private var tint: Color { AgentState.needsYou.tint }
    private var plain: Bool { ask.options.contains { $0.action == .allow } }
    private var chat: URL? {
        AgentWidgetLink.url(macId: item.macId, project: item.row.project, terminalId: item.row.terminalId)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            if !ask.question.isEmpty {
                Text(ask.question)
                    .font(.system(size: 14, weight: .semibold))
                    .lineLimit(2)
                    .privacySensitive()
            }
            let details = AgentAskDetails(ask.details.components(separatedBy: "\n"))
            if !details.about.isEmpty, !ask.details.isEmpty {
                Text(details.about.joined(separator: "\n"))
                    .font(.system(size: 12, design: .monospaced))
                    .foregroundStyle(.secondary)
                    .lineLimit(max(1, (compact ? 2 : 4) - details.kept.count))
                    .privacySensitive()
            }
            if !details.kept.isEmpty {
                Text(details.kept.joined(separator: "\n"))
                    .font(.system(size: 12))
                    .foregroundStyle(.secondary)
                    .fixedSize(horizontal: false, vertical: true)
                    .privacySensitive()
            }
            options
            if let error = ask.error {
                Text(error)
                    .font(.system(size: 12))
                    .foregroundStyle(AgentState.error.tint)
                    .lineLimit(2)
            }
            if let words = chatWords, let chat {
                Link(destination: chat) {
                    Text(words)
                        .font(.system(size: 13))
                        .foregroundStyle(AgentState.done.tint)
                        .lineLimit(1)
                        .frame(maxWidth: .infinity, minHeight: 20, alignment: .leading)
                        .contentShape(Rectangle())
                }
            }
        }
        .padding(10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(tint.opacity(0.12), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .overlay {
            RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(tint.opacity(0.35))
        }
        .invalidatableContent()
    }

    @ViewBuilder
    private var options: some View {
        if plain {
            HStack(spacing: 8) {
                ForEach(ask.options.filter { $0.action != .always }.reversed()) { option in
                    capsule(option)
                }
            }
            if let always = ask.options.first(where: { $0.action == .always }) {
                capsule(always, size: 14, height: 34)
            }
        } else {
            ForEach(ask.options.prefix(Self.shownOptions)) { option in
                press(option) {
                    HStack(spacing: 10) {
                        Text(option.key)
                            .font(.system(size: 12, weight: .semibold))
                            .monospacedDigit()
                            .foregroundStyle(tint)
                            .frame(width: 22, height: 22)
                            .background(tint.opacity(0.18), in: Circle())
                        Text(option.label)
                            .font(.system(size: 14))
                            .lineLimit(1)
                        Spacer(minLength: 0)
                    }
                    .padding(.horizontal, 10)
                    .frame(maxWidth: .infinity, minHeight: compact ? 34 : 38)
                    .background(Color.white.opacity(0.1), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                }
                .accessibilityLabel("Option \(option.key): \(option.label)")
            }
        }
    }

    /// What only the chat does: the answers left out here, or one in words.
    private var chatWords: String? {
        if ask.options.isEmpty { return "Open the chat to answer" }
        if !plain, ask.options.count > Self.shownOptions { return "Open the chat for more answers" }
        return ask.written ? "Open the chat to type an answer" : nil
    }

    private func capsule(_ option: AgentWidgetAsk.Option, size: CGFloat = 15, height: CGFloat = 36) -> some View {
        let allow = option.action == .allow
        return press(option) {
            Text(option.label)
                .font(.system(size: size, weight: .semibold))
                .lineLimit(1)
                .foregroundStyle(allow ? .black : .white)
                .padding(.horizontal, 12)
                .frame(maxWidth: .infinity, minHeight: height)
                .background(allow ? tint : Color.white.opacity(0.14), in: Capsule())
        }
    }

    @ViewBuilder
    private func press(_ option: AgentWidgetAsk.Option, @ViewBuilder label: () -> some View) -> some View {
        if let answer = AgentWidgetAnswer(option, on: item) {
            if locked {
                Button(intent: WidgetAnswerUnlockIntent(answer), label: label).buttonStyle(.plain)
            } else {
                Button(intent: WidgetAnswerIntent(answer), label: label).buttonStyle(.plain)
            }
        } else {
            label()
        }
    }
}
