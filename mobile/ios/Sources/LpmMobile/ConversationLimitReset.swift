import SwiftUI

/// Lets a conversation a usage limit stopped go on by itself once it resets, as the limit
/// bar does, or takes that back. The desktop's ConversationLimitReset.
struct ConversationLimitReset: View {
    @Environment(AppModel.self) private var model
    let term: TerminalInfo
    let stop: LimitStop

    var body: some View {
        if stop.kind == "limit", let at = stop.continues?.at ?? stop.continueAt {
            // The words change at midnight, and the offer goes at the reset.
            TimelineView(.explicit([.now, Calendar.current.startOfDay(for: .now.addingTimeInterval(86_400)),
                                    Date(timeIntervalSince1970: at / 1000)].sorted())) { context in
                let now = context.date.timeIntervalSince1970 * 1000
                let when = LimitStop.whenWords(at, now: now)
                if let continues = stop.continues {
                    HStack(spacing: 10) {
                        Text("Continues \(when)").foregroundStyle(.secondary)
                        Button("Cancel") { model.cancelContinue(continues) }
                            .fontWeight(.semibold)
                    }
                    .font(.footnote)
                } else if at > now {
                    Button("Continue \(when)") { model.continueAtReset(term) }
                        .buttonStyle(.bordered)
                        .buttonBorderShape(.capsule)
                        .controlSize(.small)
                }
            }
        }
    }
}
