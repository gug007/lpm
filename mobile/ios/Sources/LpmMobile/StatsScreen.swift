import SwiftUI

/// The Stats screen: local agent token-usage for the paired Mac, mirroring the
/// desktop Stats page. Pushed as a NavigationLink destination, so it only sets an
/// inline title and leans on the wrapping NavigationStack.
///
/// A period segmented control sits at the top; below it a scroll of grouped-style
/// cards: four summary tiles, a daily activity chart, provider / model / project
/// breakdowns, recent sessions, and a privacy footer. While a reload is in flight
/// with data already on screen, the content dims rather than blanking.
struct StatsScreen: View {
    @Environment(AppModel.self) private var model

    private let periods: [(days: Int, label: String)] = [
        (1, "Today"), (7, "7 days"), (30, "30 days"), (0, "All time"),
    ]

    var body: some View {
        ScrollView {
            VStack(spacing: 16) {
                if model.canShowWeeklyRecap { WeeklyRecapEntryRow() }
                periodPicker
                stateContent
            }
            .padding(.horizontal, 16)
            .padding(.top, 10)
            .padding(.bottom, 28)
        }
        .background(Color(.systemGroupedBackground).ignoresSafeArea())
        .navigationTitle("Stats")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if model.statsMachines.count > 1 {
                ToolbarItem(placement: .topBarTrailing) { StatsMachineMenu() }
            }
        }
        .refreshable { await model.refreshStats() }
        .task { model.openStats() }
        .onDisappear { model.statsScreenDidClose() }
    }

    private var periodPicker: some View {
        Picker("Period", selection: Binding(
            get: { model.statsDays },
            set: { model.pickStats(days: $0) }
        )) {
            ForEach(periods, id: \.days) { period in
                Text(period.label).tag(period.days)
            }
        }
        .pickerStyle(.segmented)
    }

    @ViewBuilder
    private var stateContent: some View {
        if let stats = model.stats {
            StatsBody(stats: stats, days: model.statsDays, machine: model.statsMachine)
                .opacity(model.statsLoading ? 0.6 : 1)
                .animation(.easeOut(duration: 0.2), value: model.statsLoading)
        } else if model.statsLoading {
            StatsLoadingSkeleton()
        } else if let error = model.statsError {
            StatsErrorCard(message: error) { model.loadStats(days: model.statsDays) }
        } else {
            StatsLoadingSkeleton()
        }
    }
}

// MARK: - Body

private struct StatsBody: View {
    @Environment(AppModel.self) private var model
    let stats: AgentStats
    let days: Int
    let machine: String

    private var totalFiles: Int {
        stats.sources.reduce(0) { $0 + $1.files }
    }
    /// One paired computer's stats name its projects by its own ids.
    private var localNames: Bool { machine == "all" || machine == "local" }

    var body: some View {
        VStack(spacing: 16) {
            if stats.totals.totalTokens == 0 {
                // The numbers' own period: they stay up, dimmed, while another one loads.
                StatsEmptyCard(
                    text: StatsEmptyText(days: stats.days, machine: machine, machines: stats.machines,
                                         earlier: model.earlierUsage.answer),
                    earlier: model.earlierUsage.answer
                ) { model.pickStats(days: $0) }
            } else {
                let models = usageModelRows(stats.models)
                StatsSummaryTiles(stats: stats, days: days, modelCount: models.count)
                if let chart = UsageActivityChart(stats, days: days) {
                    StatsActivityCard(chart: chart).id("\(days) \(machine)")
                }
                ProviderBreakdownCard(providers: stats.providers, total: stats.totals.totalTokens)
                if !models.isEmpty { StatsModelsCard(rows: models) }
                StatsProjectsCard(rows: UsageProjects.rows(stats.projects, copies: stats.copies),
                                  days: days, localNames: localNames)
                StatsSessionsCard(
                    sessions: stats.recentSessions,
                    days: days,
                    machineNames: Dictionary(stats.machines.map { ($0.id, $0.name) }) { first, _ in first },
                    localNames: localNames
                )
            }
            StatsFooter(totalFiles: totalFiles, machine: machine, machines: stats.machines)
        }
    }
}

// MARK: - Summary tiles

private struct StatsSummaryTiles: View {
    let stats: AgentStats
    let days: Int
    let modelCount: Int

    private var columns: [GridItem] {
        [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)]
    }

    var body: some View {
        let totals = stats.totals
        let peak = mostActiveDay(stats.daily)
        let cache = cacheShare(totals)
        let reasoning = reasoningShare(totals)
        let cost = estimateTotalCost(stats.models)
        let singleDay = days == 1
        let projectCount = UsageProjects.count(stats.projects, copies: stats.copies)

        LazyVGrid(columns: columns, spacing: 12) {
            StatTile(
                label: "Total tokens",
                value: formatTokenCount(totals.totalTokens),
                caption: cost > 0
                    ? "≈ \(formatUsd(cost)) API cost"
                    : singleDay
                        ? "so far today"
                        : peak.map { "Peak \(formatTokenCount($0.totalTokens)) on \(shortUsageDate($0.date))" }
            )

            StatTile(
                label: "Input",
                value: formatTokenCount(totals.inputTokens),
                caption: cache > 0 ? "\(formatPercent(cache)) read from cache" : "Nothing read from cache"
            ) {
                if cache > 0 {
                    StatsShareBar(fraction: cache, color: .secondary)
                }
            }

            StatTile(
                label: "Output",
                value: formatTokenCount(totals.outputTokens),
                caption: reasoning > 0 ? "\(formatPercent(reasoning)) spent reasoning" : "No reasoning tokens"
            )

            StatTile(
                label: "Sessions",
                value: stats.sessions.formatted(),
                caption: "Across \(projectCount) project\(projectCount == 1 ? "" : "s") · \(modelCount) model\(modelCount == 1 ? "" : "s")"
            )
        }
    }
}

private struct StatTile<Accessory: View>: View {
    let label: String
    let value: String
    var caption: String? = nil
    @ViewBuilder var accessory: () -> Accessory

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(label.uppercased())
                .font(.caption2.weight(.semibold))
                .foregroundStyle(.secondary)
                .lineLimit(1)

            Text(value)
                .font(.title2.weight(.semibold))
                .monospacedDigit()
                .lineLimit(1)
                .minimumScaleFactor(0.7)

            accessory()

            if let caption {
                Text(caption)
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
            }
        }
        .frame(maxWidth: .infinity, minHeight: 84, alignment: .topLeading)
        .padding(14)
        .background(Color(.secondarySystemGroupedBackground),
                    in: RoundedRectangle(cornerRadius: 16, style: .continuous))
    }
}

extension StatTile where Accessory == EmptyView {
    init(label: String, value: String, caption: String? = nil) {
        self.init(label: label, value: value, caption: caption) { EmptyView() }
    }
}

// MARK: - Shared bar

struct StatsShareBar: View {
    var fraction: Double
    var color: Color
    var height: CGFloat = 5

    var body: some View {
        GeometryReader { geo in
            ZStack(alignment: .leading) {
                Capsule().fill(Color(.tertiarySystemFill))
                Capsule()
                    .fill(color)
                    .frame(width: max(0, min(1, fraction)) * geo.size.width)
            }
        }
        .frame(height: height)
    }
}

// MARK: - Provider breakdown

private struct ProviderBreakdownCard: View {
    let providers: [UsageBreakdown]
    let total: Int

    private var sorted: [UsageBreakdown] {
        providers.sorted { $0.tokens.totalTokens > $1.tokens.totalTokens }
    }

    var body: some View {
        StatsSectionCard(title: "Providers") {
            if sorted.isEmpty {
                StatsEmptyRow(text: "No provider usage yet")
            } else {
                VStack(spacing: 14) {
                    ForEach(sorted) { provider in
                        let meta = providerMeta(provider.key)
                        let share = Double(provider.tokens.totalTokens) / Double(max(1, total))
                        VStack(alignment: .leading, spacing: 6) {
                            HStack(spacing: 8) {
                                Circle().fill(meta.color).frame(width: 9, height: 9)
                                Text(meta.label).font(.subheadline.weight(.medium))
                                Spacer(minLength: 8)
                                Text(formatTokenCount(provider.tokens.totalTokens))
                                    .font(.subheadline.weight(.semibold))
                                    .monospacedDigit()
                            }
                            StatsShareBar(fraction: share, color: meta.color)
                            Text("\(sessionCount(provider.sessions)) · \(formatPercent(share))")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                                .monospacedDigit()
                        }
                    }
                }
            }
        }
    }
}

// MARK: - Footer

private struct StatsFooter: View {
    let totalFiles: Int
    let machine: String
    let machines: [UsageMachine]

    private var several: Bool { machines.count > 1 && machine != "local" }

    private var scannedWhere: String {
        if machine == StatsMachines.all {
            return " on \(machines.filter(\.isCounted).count) \(StatsMachines.noun(machines).many)"
        }
        return machines.first { $0.id == machine }.map { " on \($0.name)" } ?? ""
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            if several {
                Text("Each \(StatsMachines.noun(machines).one) reads its own history and shares only usage numbers. Prompts and responses aren't included.")
                Text("\(totalFiles.formatted()) history files scanned\(scannedWhere)")
            } else {
                Text("Usage metadata stays on your Mac. Prompts and responses aren't included.")
                Text("\(totalFiles.formatted()) local history files scanned")
            }
        }
        .font(.caption2)
        .foregroundStyle(.secondary)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.top, 4)
    }
}

// MARK: - Error / loading states

private struct StatsErrorCard: View {
    let message: String
    let retry: () -> Void

    var body: some View {
        VStack(spacing: 12) {
            Image(systemName: "exclamationmark.triangle")
                .font(.system(size: 32))
                .foregroundStyle(.orange)
            Text("Couldn't load stats")
                .font(.headline)
            Text(message)
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
            Button(action: retry) {
                Text("Try Again")
            }
            .buttonStyle(.borderedProminent)
            .buttonBorderShape(.capsule)
            .padding(.top, 2)
        }
        .messageCard()
    }
}

private struct StatsLoadingSkeleton: View {
    private var columns: [GridItem] {
        [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)]
    }

    var body: some View {
        VStack(spacing: 16) {
            LazyVGrid(columns: columns, spacing: 12) {
                ForEach(0..<4, id: \.self) { _ in
                    VStack(alignment: .leading, spacing: 10) {
                        SkeletonBar(width: 70, height: 10)
                        SkeletonBar(width: 96, height: 22)
                        SkeletonBar(width: 120, height: 9)
                    }
                    .frame(maxWidth: .infinity, minHeight: 84, alignment: .topLeading)
                    .padding(14)
                    .background(Color(.secondarySystemGroupedBackground),
                                in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                    .shimmer()
                }
            }

            ForEach([180, 150], id: \.self) { chartHeight in
                RoundedRectangle(cornerRadius: 20, style: .continuous)
                    .fill(Color(.secondarySystemGroupedBackground))
                    .frame(height: CGFloat(chartHeight))
                    .shimmer()
            }
        }
        .allowsHitTesting(false)
        .transition(.opacity)
    }
}

// MARK: - Building blocks

struct StatsSectionCard<Content: View>: View {
    let title: String
    var detail: String?
    @ViewBuilder var content: () -> Content

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text(title)
                    .fontWeight(.semibold)
                if let detail {
                    Spacer(minLength: 8)
                    Text(detail)
                        .foregroundStyle(.secondary)
                }
            }
            .font(.subheadline)
            .lineLimit(detail == nil ? nil : 1)
            content()
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .background(Color(.secondarySystemGroupedBackground),
                    in: RoundedRectangle(cornerRadius: 20, style: .continuous))
    }
}

struct StatsEmptyRow: View {
    let text: String

    var body: some View {
        Text(text)
            .font(.caption)
            .foregroundStyle(.secondary)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.vertical, 4)
    }
}
