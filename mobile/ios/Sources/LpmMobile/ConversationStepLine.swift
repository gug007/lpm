import SwiftUI

/// A line of a steps card that opens to more below it, tinted red when it failed,
/// or a call inside an opened line.
struct ConversationStepLine<Line: View, Trailing: View, Detail: View, Folded: View>: View {
    let state: ConversationTool.State
    let running: Bool
    let spoken: String
    var nested = false
    /// Opens itself when this turns true: a step that failed shows why.
    var opens = false
    @ViewBuilder let line: (_ expanded: Bool) -> Line
    /// What ends the line, before its chevron.
    @ViewBuilder let trailing: () -> Trailing
    @ViewBuilder let detail: () -> Detail
    /// What shows under the line while it's shut.
    @ViewBuilder var folded: () -> Folded
    @State private var expanded = false

    var body: some View {
        ConversationStepBox(nested: nested, failed: state == .failed) {
            Button { expanded.toggle() } label: {
                HStack(alignment: .firstTextBaseline, spacing: 7) {
                    ConversationMark(state: state, running: running)
                    line(expanded)
                    Spacer(minLength: 4)
                    trailing()
                    ConversationChevron(expanded: expanded)
                }
                .frame(minHeight: 24)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("\(ConversationMark.tone(state: state, running: running).word), \(spoken)")
            .accessibilityValue(expanded ? "Expanded" : "Collapsed")
            if expanded { detail() } else { folded() }
        }
        .onChange(of: opens, initial: true) { _, now in
            if now { expanded = true }
        }
    }
}

extension ConversationStepLine where Trailing == EmptyView {
    init(state: ConversationTool.State, running: Bool, spoken: String, nested: Bool = false, opens: Bool = false,
         @ViewBuilder line: @escaping (_ expanded: Bool) -> Line, @ViewBuilder detail: @escaping () -> Detail,
         @ViewBuilder folded: @escaping () -> Folded) {
        self.init(state: state, running: running, spoken: spoken, nested: nested, opens: opens, line: line,
                  trailing: { EmptyView() }, detail: detail, folded: folded)
    }
}

extension ConversationStepLine where Folded == EmptyView {
    init(state: ConversationTool.State, running: Bool, spoken: String, nested: Bool = false, opens: Bool = false,
         @ViewBuilder line: @escaping (_ expanded: Bool) -> Line, @ViewBuilder trailing: @escaping () -> Trailing,
         @ViewBuilder detail: @escaping () -> Detail) {
        self.init(state: state, running: running, spoken: spoken, nested: nested, opens: opens, line: line,
                  trailing: trailing, detail: detail, folded: { EmptyView() })
    }
}

extension ConversationStepLine where Trailing == EmptyView, Folded == EmptyView {
    init(state: ConversationTool.State, running: Bool, spoken: String, nested: Bool = false, opens: Bool = false,
         @ViewBuilder line: @escaping (_ expanded: Bool) -> Line, @ViewBuilder detail: @escaping () -> Detail) {
        self.init(state: state, running: running, spoken: spoken, nested: nested, opens: opens, line: line,
                  trailing: { EmptyView() }, detail: detail, folded: { EmptyView() })
    }
}

/// A step's line and what opens under it, tinted red when it failed, or a call inside
/// an opened line.
struct ConversationStepBox<Content: View>: View {
    var nested = false
    let failed: Bool
    @ViewBuilder let content: () -> Content

    var body: some View {
        VStack(alignment: .leading, spacing: 8, content: content)
            .padding(.horizontal, nested ? 0 : 10)
            .padding(.vertical, nested ? 2 : 7)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(nested || !failed ? Color.clear : Color.red.opacity(0.06))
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
