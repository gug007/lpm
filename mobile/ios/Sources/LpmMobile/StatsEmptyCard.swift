import SwiftUI

/// A period with no usage in it, with the way to the shortest longer one that has some.
struct StatsEmptyCard: View {
    let text: StatsEmptyText
    let earlier: EarlierUsage.Answer
    let openPeriod: (Int) -> Void

    var body: some View {
        VStack(spacing: 12) {
            Image(systemName: "chart.bar.xaxis")
                .font(.system(size: 34, weight: .regular))
                .foregroundStyle(.secondary)
            Text(text.title)
                .font(.headline)
                .multilineTextAlignment(.center)
            Text(text.body)
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
            if let action = text.action, case .period(let days) = earlier {
                Button(action) { openPeriod(days) }
                    .font(.subheadline.weight(.medium))
                    .padding(.top, 2)
            } else if earlier == .never {
                agents
            }
        }
        .messageCard()
    }

    private var agents: some View {
        HStack(spacing: 16) {
            ForEach(["claude", "codex"], id: \.self) { key in
                let meta = providerMeta(key)
                HStack(spacing: 6) {
                    Circle().fill(meta.color).frame(width: 8, height: 8)
                    Text(meta.label)
                }
            }
        }
        .font(.caption)
        .foregroundStyle(.secondary)
        .padding(.top, 2)
    }
}
