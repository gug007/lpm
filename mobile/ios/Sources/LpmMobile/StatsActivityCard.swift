import Charts
import SwiftUI

/// The Stats screen's bars: the period's days, or today hour by hour once the Mac says.
struct StatsActivityCard: View {
    let chart: UsageActivityChart

    var body: some View {
        StatsSectionCard(title: "Token activity") {
            Chart(chart.points) { point in
                BarMark(
                    x: .value(chart.hourly ? "Hour" : "Day", point.date, unit: chart.hourly ? .hour : .day),
                    y: .value("Tokens", point.tokens)
                )
                .foregroundStyle(by: .value("Provider", point.provider))
            }
            .chartForegroundStyleScale([
                providerMeta("claude").short: providerMeta("claude").color,
                providerMeta("codex").short: providerMeta("codex").color,
            ])
            .chartLegend(position: .top, alignment: .leading, spacing: 8)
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
            .frame(height: 200)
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
