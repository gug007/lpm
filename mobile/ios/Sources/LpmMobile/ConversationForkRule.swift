import SwiftUI

/// Where this chat and a fork of it part, with the way to the other one while its
/// tab is open (the desktop's ConversationForkMark).
struct ConversationForkRule: View {
    let mark: ConversationForkMark
    var onOpen: (() -> Void)?

    private var lead: String { mark.kind == .from ? "Forked from" : "Forked here into" }

    var body: some View {
        VStack(spacing: 4) {
            TimelineView(MidnightSchedule()) { context in
                let when = mark.when(now: context.date)
                HStack(spacing: 10) {
                    line
                    (Text(Image(systemName: "arrow.triangle.branch")) + Text(" \(lead) ")
                        + Text(mark.label).fontWeight(.semibold).foregroundColor(.secondary)
                        + Text(" · \(when)"))
                        .font(.caption2.weight(.medium))
                        .foregroundStyle(.tertiary)
                        .multilineTextAlignment(.center)
                        .lineLimit(2)
                        .layoutPriority(1)
                        .accessibilityLabel("\(lead) \(mark.label), \(when)")
                    line
                }
            }
            if let onOpen {
                Button(mark.kind == .from ? "Open Original" : "Open Fork", action: onOpen)
                    .font(.caption.weight(.semibold))
                    .buttonStyle(.borderless)
                    .tint(.blue)
            }
        }
        .padding(.vertical, 2)
        .accessibilityElement(children: .contain)
    }

    private var line: some View {
        Rectangle().fill(Color.primary.opacity(0.12)).frame(minWidth: 16, maxHeight: 1)
    }
}
