import SwiftUI

/// Over the Stats chart: which color is whose and, with a bar picked, its tokens of each
/// agent, their total and what they'd cost.
struct StatsActivityLegend: View {
    let bar: UsageActivityChart.Bar?

    var body: some View {
        HStack(spacing: 9) {
            entry("claude", bar?.usage.claudeTokens)
            entry("codex", bar?.usage.codexTokens)
            Spacer(minLength: 0)
            if let bar {
                Text(bar.total).fontWeight(.semibold)
            }
        }
        .font(.caption2)
        .monospacedDigit()
        .lineLimit(1)
        .minimumScaleFactor(0.6)
    }

    private func entry(_ provider: String, _ tokens: Int?) -> some View {
        let meta = providerMeta(provider)
        return HStack(spacing: 5) {
            Circle()
                .fill(meta.color)
                .frame(width: 7.5, height: 7.5)
            Text(meta.short)
                .foregroundStyle(.secondary)
            if let tokens {
                Text(formatTokenCount(tokens)).fontWeight(.semibold)
            }
        }
        .accessibilityElement(children: .combine)
    }
}
