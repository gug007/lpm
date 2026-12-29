import SwiftUI

/// One tool's usage card: who it is, when it last reported, and its weekly and
/// 5-hour meters — the weekly one alone for a plan with no 5-hour window. A card
/// whose numbers have gone stale keeps showing them, just dimmed, so the reading
/// is never silently replaced by nothing.
struct UsageProviderCardView: View {
    let data: ProviderLimits
    /// Unix millis on the phone's clock, for the windows the tools stamped.
    let now: Double
    /// The same moment on the Mac's clock, for the `updatedAt` the Mac stamped.
    let macNow: Double
    let title: String
    var subtitle: String? = nil
    /// A Claude account's plan, left out while it isn't known: its reading names only
    /// the model that replied last. Codex's reading has the plan itself.
    var plan: String? = nil
    /// Lines under the meters — the usage rows add which sessions use the
    /// account and the day's spend, which the windows themselves don't carry.
    var footer: [String] = []
    var fill = Color(.secondarySystemGroupedBackground)
    /// Leads with the 5-hour meter, for a usage row whose own window is it.
    var fiveHourFirst = false
    /// The bell for a window, by its reminder name (`fiveHour` or `weekly`).
    var reminder: ((_ window: String, _ win: LimitWindow?) -> MeterReminder?)? = nil
    /// Reads the account again, for a card whose reading is old.
    var reader: UsageReader? = nil

    private var stale: Bool { macNow - Double(data.updatedAt) > staleMs }
    private var old: Bool { macNow - Double(data.updatedAt) > oldMs }
    private var tag: String? {
        (data.provider == "claude" ? plan : data.label).flatMap { $0.isEmpty ? nil : $0 }
    }
    /// The way to a fresh reading while the one shown is getting old.
    private var rereader: UsageReader? { stale && !old ? reader : nil }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            header

            Divider().padding(.vertical, 12)

            if old {
                UsageOldReadingView(data: data, macNow: macNow, reader: reader)
            } else {
                VStack(spacing: 18) {
                    if data.noFiveHour {
                        weeklyMeter
                    } else if fiveHourFirst {
                        fiveHourMeter
                        weeklyMeter
                    } else {
                        weeklyMeter
                        fiveHourMeter
                    }
                }
                if let error = rereader?.error {
                    Text(error)
                        .font(.caption)
                        .foregroundStyle(.red)
                        .fixedSize(horizontal: false, vertical: true)
                        .padding(.top, 12)
                }
            }

            if !footer.isEmpty {
                Divider().padding(.vertical, 12)
                VStack(alignment: .leading, spacing: 4) {
                    ForEach(footer, id: \.self) { line in
                        Text(line)
                            .font(.caption)
                            .foregroundStyle(.secondary)
                            .monospacedDigit()
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
            }
        }
        .padding(16)
        .background(fill, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
    }

    private var weeklyMeter: some View {
        UsageMeterView(label: "Weekly", win: data.weekly, windowMs: weeklyMs, now: now, stale: stale,
                       reminder: reminder?(LimitReminder.weekly, data.weekly))
    }

    private var fiveHourMeter: some View {
        UsageMeterView(label: "5-hour", win: data.fiveHour, windowMs: fiveHourMs, now: now, stale: stale,
                       reminder: reminder?(LimitReminder.fiveHour, data.fiveHour))
    }

    /// One row while it fits; then the timestamp drops to its own line, then the
    /// plan capsule does too. Large text crowds the name out of a single row, and
    /// the card is worthless if its identity truncates to "C…".
    private var header: some View {
        VStack(alignment: .leading, spacing: 3) {
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 0) {
                    identity
                    Spacer(minLength: 8)
                    updated
                }
                VStack(alignment: .leading, spacing: 6) {
                    identity
                    updated.padding(.leading, 16)
                }
                VStack(alignment: .leading, spacing: 6) {
                    name
                    if let tag { planCapsule(tag).padding(.leading, 16) }
                    updated.padding(.leading, 16)
                }
            }

            if let subtitle, !subtitle.isEmpty {
                Text(subtitle)
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
                    .truncationMode(.middle)
                    .padding(.leading, 16)
            }
        }
        .accessibilityElement(children: rereader == nil ? .combine : .contain)
    }

    private var identity: some View {
        HStack(spacing: 8) {
            name
            if let tag { planCapsule(tag) }
        }
    }

    private var name: some View {
        HStack(spacing: 8) {
            Circle()
                .fill(providerMeta(data.provider).color)
                .frame(width: 8, height: 8)
                .opacity(stale ? 0.5 : 1)

            Text(title)
                .font(.subheadline.weight(.semibold))
                .fixedSize(horizontal: false, vertical: true)
        }
    }

    private func planCapsule(_ label: String) -> some View {
        Text(label.uppercased())
            .font(.caption2.weight(.medium))
            .foregroundStyle(.secondary)
            .fixedSize(horizontal: false, vertical: true)
            .padding(.horizontal, 6)
            .padding(.vertical, 2)
            .background(Color(.tertiarySystemFill), in: Capsule())
    }

    private var updated: some View {
        HStack(spacing: 8) {
            Text(updatedText(data.updatedAt, now: macNow))
                .font(.caption2)
                .foregroundStyle(.secondary)
                .monospacedDigit()
                .fixedSize(horizontal: false, vertical: true)
                .opacity(stale ? 0.6 : 1)
            if let rereader { UsageReadButton(reader: rereader) }
        }
    }
}
