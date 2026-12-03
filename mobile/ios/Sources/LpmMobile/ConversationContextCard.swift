import SwiftUI

/// What the context meter says in full: how much of the window is left and used,
/// what the session has cost where the agent says, and how far into its plan's week
/// the account is.
struct ConversationContextCard: View {
    @Environment(AppModel.self) private var model
    let meter: ConversationMeter

    var body: some View {
        let usage = meter.usage
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .firstTextBaseline) {
                Text("Context").fontWeight(.semibold).foregroundStyle(.primary)
                Spacer(minLength: 16)
                Text("\(usage.left)% left")
                    .fontWeight(usage.isLow ? .semibold : .regular)
                    .foregroundStyle(usage.tint(.primary, text: true))
            }
            bar(usage)
            Text("\(usage.tokens) used").foregroundStyle(.tertiary)
            if let cost = usage.cost { row("This session", formatCost(cost)) }
            if let weekly = meter.weeklyUsed(model.usage.snapshot) {
                row("\(meter.agent) plan, this week", "\(Int(weekly.rounded()))% used")
            }
            Divider()
            Text("\(meter.agent) compacts the conversation on its own when context runs low.")
                .foregroundStyle(.tertiary)
                .fixedSize(horizontal: false, vertical: true)
        }
        .font(.footnote)
        .foregroundStyle(.secondary)
        .padding(12)
        .frame(width: 256)
        .onAppear { if model.usage.snapshot == nil { model.client?.requestLimits() } }
    }

    private func bar(_ usage: ConversationUsage) -> some View {
        GeometryReader { proxy in
            Capsule()
                .fill(usage.tint(.secondary))
                .frame(width: proxy.size.width * usage.usedFraction)
        }
        .frame(height: 6)
        .background(Color.primary.opacity(0.12), in: Capsule())
        .clipShape(Capsule())
        .accessibilityHidden(true)
    }

    private func row(_ label: String, _ value: String) -> some View {
        HStack(alignment: .firstTextBaseline) {
            Text(label)
            Spacer(minLength: 16)
            Text(value).monospacedDigit().foregroundStyle(.primary)
        }
    }
}
