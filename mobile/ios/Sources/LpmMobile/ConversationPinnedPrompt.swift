import SwiftUI

/// One line across the top of the conversation: the prompt of the turn being read, which
/// a tap goes back to, the chat's pins, and the way to the prompts around it. The
/// desktop's ConversationPinnedPrompt.
struct ConversationPinnedPrompt: View {
    /// Nil in a chat with pins and no prompt.
    let line: ConversationPromptLine?
    /// Given while there are any.
    let pins: ConversationPinsChip?
    let seesEnd: Bool
    let onShow: (String) -> Void
    /// Lists the prompts.
    let onList: () -> Void
    /// To the prompt before, or the next one.
    let onStep: (_ next: Bool) -> Void

    var body: some View {
        HStack(spacing: 8) {
            if let prompt = line?.prompt {
                Button { onShow(prompt.row) } label: {
                    HStack(spacing: 8) {
                        Image(systemName: "arrow.up")
                            .imageScale(.small)
                            .foregroundStyle(.tertiary)
                        if VideoRequest.read(prompt.text) != nil {
                            Image(systemName: "video").imageScale(.small).foregroundStyle(AgentPause.tint)
                        }
                        Text(Self.said(prompt.text))
                            .lineLimit(1)
                            .truncationMode(.tail)
                            .frame(maxWidth: .infinity, alignment: .leading)
                        if let at = prompt.at, pins == nil {
                            Text(at, format: .dateTime.hour().minute())
                                .font(.caption)
                                .foregroundStyle(.tertiary)
                                .monospacedDigit()
                        }
                    }
                    .frame(minHeight: Self.minHeight)
                    .contentShape(Rectangle())
                }
                .accessibilityLabel("Back to the prompt: \(Self.said(prompt.text))")
            } else {
                Spacer(minLength: 0)
            }
            pins
            if let line, line.several {
                HStack(spacing: 0) {
                    Divider().frame(height: 18)
                    button("list.bullet", "List Your Prompts", action: onList)
                    button("chevron.up", "Previous Prompt", enabled: line.before != nil) { onStep(false) }
                    button("chevron.down", "Next Prompt", enabled: line.after != nil && !seesEnd) { onStep(true) }
                }
            }
        }
        .buttonStyle(.plain)
        .font(.footnote)
        .foregroundStyle(.secondary)
        .padding(.leading, 16)
        .padding(.trailing, line?.several == true ? 6 : 16)
        .frame(maxWidth: 680)
        .frame(maxWidth: .infinity, minHeight: Self.minHeight)
        .background(.bar)
        .overlay(alignment: .bottom) { Divider() }
    }

    private func button(_ symbol: String, _ label: String, enabled: Bool = true,
                        action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: symbol)
                .imageScale(.small)
                .fontWeight(.semibold)
                .frame(width: 38)
                .frame(minHeight: Self.minHeight)
                .contentShape(Rectangle())
        }
        .disabled(!enabled)
        .opacity(enabled ? 1 : 0.35)
        .accessibilityLabel(label)
    }

    private static let minHeight: CGFloat = 34

    /// Where a row brought to the top lands, under the line at text size `size`: the row
    /// there is the one being read, so going to a prompt has the line name it.
    static func room(_ size: DynamicTypeSize) -> CGFloat {
        let traits = UITraitCollection(preferredContentSizeCategory: UIContentSizeCategory(size))
        let line = UIFont.preferredFont(forTextStyle: .footnote, compatibleWith: traits).lineHeight
        return max(minHeight, line.rounded(.up)) + 6
    }

    /// A prompt's own words on one line, without the lines it quotes or the command that
    /// asks for a video.
    static func said(_ text: String) -> String {
        if let video = VideoRequest.read(text) { return video.about.isEmpty ? "Video" : said(video.about) }
        let own = text.split(separator: "\n", omittingEmptySubsequences: false)
            .filter { !$0.trimmingCharacters(in: .whitespaces).hasPrefix(">") }
            .joined(separator: " ")
        let words = own.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? text : own
        let line = words.replacingOccurrences(of: "\\[Image #\\d+\\]", with: " ", options: .regularExpression)
            .split(whereSeparator: \.isWhitespace).joined(separator: " ")
        return line.isEmpty ? "Image" : line
    }
}

/// The row at the top of the conversation, kept out of the conversation's own state
/// so scrolling draws only the pinned prompt again.
@Observable
final class ConversationTopRow {
    var row: String?
    /// Where it starts down the screen, less than nothing once that's over the top.
    @ObservationIgnored var y: CGFloat = 0
}

extension View {
    /// Keeps in `top` that this is the row `line` points down the screen, while it is.
    func tracked(_ row: String, at line: CGFloat, by top: ConversationTopRow) -> some View {
        onGeometryChange(for: CGFloat?.self) { proxy in
            let frame = proxy.frame(in: .scrollView)
            return frame.minY <= line && frame.maxY > line ? frame.minY : nil
        } action: { y in
            guard let y else { return }
            top.y = y
            if top.row != row { top.row = row }
        }
    }
}

/// The line for the turn whose row is at the top, over the conversation or, with `pins`,
/// beside it; `onShow` goes to a prompt's row.
struct ConversationPinnedPromptOver: View {
    let rows: [ConversationRow]
    let top: ConversationTopRow
    /// Where a row brought to the top lands.
    let room: CGFloat
    let seesEnd: Bool
    var pins: ConversationPinsChip?
    let onShow: (String) -> Void
    @State private var listing = false

    /// How far a prompt's row, with the space over it, goes up before its words start to.
    private static let passed: CGFloat = 24

    var body: some View {
        let line = ConversationPromptLine.of(rows, top: top.row, always: pins != nil)
        if line != nil || pins != nil {
            ConversationPinnedPrompt(line: line, pins: pins, seesEnd: seesEnd, onShow: onShow,
                                     onList: { listing = true }, onStep: step)
                .sheet(isPresented: $listing) {
                    ConversationPromptsSheet(prompts: ConversationPromptLine.all(rows), reading: line?.prompt.row,
                                             onGo: onShow)
                }
        }
    }

    private func step(next: Bool) {
        let line = ConversationPromptLine.of(rows, top: top.row, always: pins != nil,
                                             passed: top.y < room - Self.passed)
        if let row = next ? line?.after : line?.before { onShow(row) }
    }
}
