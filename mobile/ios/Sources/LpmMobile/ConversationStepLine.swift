import SwiftUI

/// A step's line that opens to more below it, or a call inside an opened line. A step
/// that failed says so by its mark alone; a subagent's line is `tinted` red. The thought
/// that came with the step sits at the line's end, a control of its own, its words
/// opening under it.
struct ConversationStepLine<Line: View, Trailing: View, Detail: View, Folded: View>: View {
    let state: ConversationTool.State
    let running: Bool
    /// A failure a later run of the same step put right.
    var retried = false
    let spoken: String
    var nested = false
    var thought: ConversationTool? = nil
    /// The page the step made or changed, after the chevron.
    var link: ConversationStepLink? = nil
    /// It draws open until the reader shuts it.
    var opens = false
    /// A failure tints it.
    var tinted = false
    @ViewBuilder let line: (_ expanded: Bool) -> Line
    /// What ends the line, before its chevron.
    @ViewBuilder let trailing: () -> Trailing
    @ViewBuilder let detail: () -> Detail
    /// What shows under the line while it's shut.
    @ViewBuilder var folded: () -> Folded
    @Environment(\.detailedChat) private var detailed
    /// What the reader made of it and of its thought; nil leaves them as the view of
    /// the chat draws them.
    @State private var picked: Bool?
    @State private var thoughtPicked: Bool?

    private var expanded: Bool { picked ?? opens }
    private var thinking: Bool { thoughtPicked ?? detailed }

    var body: some View {
        ConversationStepBox(nested: nested, failed: tinted && state == .failed) {
            if thought != nil || link != nil {
                HStack(spacing: 0) {
                    button
                    if let link { link }
                    if let thought { ConversationThoughtChip(tool: thought, open: Binding(get: { thinking }, set: { thoughtPicked = $0 })) }
                }
            } else {
                button
            }
            if expanded { detail() } else { folded() }
            if let thought, thinking, !thought.thinking.isEmpty {
                ConversationThinking(text: thought.thinking)
            }
        }
        .preference(key: ConversationStepOpen.self, value: picked == true || thoughtPicked == true)
        .onChange(of: detailed) {
            picked = nil
            thoughtPicked = nil
        }
    }

    private var button: some View {
        Button { picked = !expanded } label: {
            HStack(alignment: .firstTextBaseline, spacing: 7) {
                ConversationMark(state: state, running: running, retried: retried)
                line(expanded)
                Spacer(minLength: 4)
                trailing()
                ConversationChevron(expanded: expanded)
            }
            .frame(minHeight: 24)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("\(ConversationMark.tone(state: state, running: running, retried: retried).word), \(spoken)")
        .accessibilityValue(expanded ? "Expanded" : "Collapsed")
    }
}

extension ConversationStepLine where Trailing == EmptyView {
    init(state: ConversationTool.State, running: Bool, retried: Bool = false, spoken: String, nested: Bool = false,
         thought: ConversationTool? = nil, link: ConversationStepLink? = nil, opens: Bool = false,
         @ViewBuilder line: @escaping (_ expanded: Bool) -> Line,
         @ViewBuilder detail: @escaping () -> Detail, @ViewBuilder folded: @escaping () -> Folded) {
        self.init(state: state, running: running, retried: retried, spoken: spoken, nested: nested, thought: thought,
                  link: link, opens: opens, line: line, trailing: { EmptyView() }, detail: detail, folded: folded)
    }
}

extension ConversationStepLine where Folded == EmptyView {
    init(state: ConversationTool.State, running: Bool, retried: Bool = false, spoken: String, nested: Bool = false,
         thought: ConversationTool? = nil, tinted: Bool = false,
         @ViewBuilder line: @escaping (_ expanded: Bool) -> Line,
         @ViewBuilder trailing: @escaping () -> Trailing, @ViewBuilder detail: @escaping () -> Detail) {
        self.init(state: state, running: running, retried: retried, spoken: spoken, nested: nested, thought: thought,
                  tinted: tinted, line: line, trailing: trailing, detail: detail, folded: { EmptyView() })
    }
}

extension ConversationStepLine where Trailing == EmptyView, Folded == EmptyView {
    init(state: ConversationTool.State, running: Bool, retried: Bool = false, spoken: String, nested: Bool = false,
         thought: ConversationTool? = nil, @ViewBuilder line: @escaping (_ expanded: Bool) -> Line,
         @ViewBuilder detail: @escaping () -> Detail) {
        self.init(state: state, running: running, retried: retried, spoken: spoken, nested: nested, thought: thought,
                  line: line, trailing: { EmptyView() }, detail: detail, folded: { EmptyView() })
    }
}

/// A line and what opens under it, tinted red when what it stands for `failed`, or a
/// call inside an opened line. On a plain line its mark lines up with the words around it.
struct ConversationStepBox<Content: View>: View {
    @Environment(\.plainSteps) private var plain
    var nested = false
    let failed: Bool
    @ViewBuilder let content: () -> Content

    var body: some View {
        if plain && !nested {
            VStack(alignment: .leading, spacing: 8, content: content)
                .padding(.vertical, 3)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(failed ? Color.red.opacity(0.06) : Color.clear,
                            in: RoundedRectangle(cornerRadius: 6, style: .continuous))
        } else {
            VStack(alignment: .leading, spacing: 8, content: content)
                .padding(.horizontal, nested ? 0 : 10)
                .padding(.vertical, nested ? 2 : 7)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(nested || !failed ? Color.clear : Color.red.opacity(0.06))
        }
    }
}

struct ConversationChevron: View {
    let expanded: Bool

    var body: some View {
        Image(systemName: "chevron.right")
            .font(.caption2.weight(.semibold))
            .foregroundStyle(.tertiary)
            .rotationEffect(.degrees(expanded ? 90 : 0))
            .accessibilityHidden(true)
    }
}
