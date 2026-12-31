import Charts
import SwiftUI

/// The Stats screen's bars: the period's days, or today hour by hour once the Mac says.
/// A tap or a slide along them picks one, whose numbers take the card's top lines.
struct StatsActivityCard: View {
    let chart: UsageActivityChart
    @State private var picked: String?

    private var bar: UsageActivityChart.Bar? { chart.bars.first { $0.id == picked } }

    var body: some View {
        StatsSectionCard(title: "Token activity", detail: bar?.label) {
            VStack(alignment: .leading, spacing: 8) {
                StatsActivityLegend(bar: bar)
                bars
            }
            .frame(height: 200)
        }
    }

    private var bars: some View {
        Chart(chart.points) { point in
            BarMark(
                x: .value(chart.hourly ? "Hour" : "Day", point.date, unit: chart.hourly ? .hour : .day),
                y: .value("Tokens", point.tokens)
            )
            .foregroundStyle(by: .value("Provider", point.provider))
            .opacity(bar == nil || bar?.id == point.bar ? 1 : 0.34)
        }
        .chartForegroundStyleScale([
            providerMeta("claude").short: providerMeta("claude").color,
            providerMeta("codex").short: providerMeta("codex").color,
        ])
        .chartLegend(.hidden)
        .chartXScale(domain: chart.domain)
        .chartYAxis {
            AxisMarks(position: .leading) { value in
                AxisGridLine()
                AxisValueLabel {
                    if let raw = value.as(Double.self) {
                        Text(formatTokenCount(Int(raw)))
                    }
                }
            }
        }
        .chartXAxis { axis }
        .chartOverlay { proxy in
            GeometryReader { geo in
                ChartScrub { x in
                    pick(at(x, proxy, geo), again: true)
                } onSlide: { x in
                    pick(at(x, proxy, geo), again: false)
                }
            }
        }
        .accessibilityRepresentation {
            HStack(spacing: 0) {
                ForEach(chart.bars) { bar in
                    Button(bar.label) { pick(bar, again: true) }
                        .accessibilityValue(bar.total)
                        .accessibilityAddTraits(bar.id == picked ? .isSelected : [])
                }
            }
        }
    }

    private func at(_ x: CGFloat, _ proxy: ChartProxy, _ geo: GeometryProxy) -> UsageActivityChart.Bar? {
        guard let plot = proxy.plotFrame,
              let date = proxy.value(atX: x - geo[plot].minX, as: Date.self) else { return nil }
        return chart.bar(at: date)
    }

    /// A tap lets go of the picked bar, on it again or where there's none; a slide keeps the last one.
    private func pick(_ bar: UsageActivityChart.Bar?, again tapped: Bool) {
        if tapped {
            picked = bar?.id == picked ? nil : bar?.id
        } else if let bar {
            picked = bar.id
        }
    }

    @AxisContentBuilder
    private var axis: some AxisContent {
        if chart.hourly {
            AxisMarks(values: .stride(by: .hour, count: 6)) { _ in
                AxisGridLine()
                AxisValueLabel(format: .dateTime.hour(), collisionResolution: .greedy(minimumSpacing: 4))
            }
        } else {
            AxisMarks(values: .stride(by: .day, count: chart.strideDays)) { _ in
                AxisGridLine()
                AxisValueLabel(format: .dateTime.month(.abbreviated).day(),
                               collisionResolution: .greedy(minimumSpacing: 4))
            }
        }
    }
}
