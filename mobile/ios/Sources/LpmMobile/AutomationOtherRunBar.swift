import SwiftUI

/// On a finished run's page: the run going now is another one, which is why this
/// page takes no reply. It's watched, and stopped, on its own page.
struct AutomationOtherRunBar: View {
    let run: AutomationLiveRun
    let onWatch: () -> Void

    var body: some View {
        HStack(spacing: 12) {
            Circle().fill(Color.blue).frame(width: 8, height: 8)
                .accessibilityHidden(true)
            TimelineView(.periodic(from: .now, by: 60)) { _ in
                (Text(automationOtherRunTitle(run)).fontWeight(.semibold)
                    + Text(started).foregroundColor(.secondary))
                    .font(.subheadline)
                    .fixedSize(horizontal: false, vertical: true)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            Button("Watch it", action: onWatch)
                .font(.subheadline.weight(.semibold))
                .buttonStyle(.bordered)
                .buttonBorderShape(.capsule)
                .controlSize(.small)
        }
        .padding(12)
        .background(Color(.secondarySystemGroupedBackground),
                    in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .padding(.horizontal, 16)
        .padding(.vertical, 8)
        .background(Color(.systemGroupedBackground))
    }

    private var started: String { run.since.map { " It started \(automationDateText($0))." } ?? "" }
}
