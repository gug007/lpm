import SwiftUI
import WidgetKit

/// The large Agents widget under its header: the first agent whose question can be
/// answered from here with its question open, then as many other agents as fit. The
/// rows go first, then the question's extra lines, so its answers always show.
struct AgentListLarge<Line: View>: View {
    let items: [AgentWidgetItem]
    let locked: Bool
    @ViewBuilder let line: (AgentWidgetItem) -> Line

    private static var rows: Int { 9 }

    var body: some View {
        if let index = items.firstIndex(where: { $0.row.ask != nil }), let ask = items[index].row.ask {
            let asking = items[index]
            let others = Array(items.enumerated().filter { $0.offset != index }.map(\.element).prefix(Self.rows))
            ViewThatFits(in: .vertical) {
                ForEach(Array((0...others.count).reversed()), id: \.self) { count in
                    list(asking, ask, others: Array(others.prefix(count)), compact: false)
                }
                list(asking, ask, others: [], compact: true)
            }
        } else {
            VStack(spacing: 0) { divided(Array(items.prefix(Self.rows))) }
        }
    }

    private func list(_ asking: AgentWidgetItem, _ ask: AgentWidgetAsk, others: [AgentWidgetItem],
                      compact: Bool) -> some View {
        VStack(spacing: 0) {
            line(asking).frame(height: 28)
            AgentWidgetAskCard(item: asking, ask: ask, locked: locked, compact: compact)
                .padding(.top, 4)
                .padding(.bottom, others.isEmpty ? 0 : 6)
            divided(others)
        }
    }

    private func divided(_ items: [AgentWidgetItem]) -> some View {
        ForEach(Array(items.enumerated()), id: \.offset) { index, item in
            if index > 0 { Divider() }
            line(item).frame(height: 28)
        }
    }
}
