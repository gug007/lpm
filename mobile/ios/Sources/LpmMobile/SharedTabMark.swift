import SwiftUI

/// Marks a tab the Mac shares, so it's never shared without showing it: how
/// many watch, orange while anyone may type, and how many wait to be let in.
struct SharedTabMark: View {
    let share: TabShare

    var body: some View {
        HStack(spacing: 4) {
            HStack(spacing: 2) {
                Image(systemName: "person.2.fill")
                if share.watching > 0 { Text("\(share.watching)").monospacedDigit() }
            }
            .foregroundStyle(share.anyoneTypes ? .orange : .teal)
            if !share.waiting.isEmpty {
                Text("\(share.waiting.count)")
                    .monospacedDigit()
                    .fontWeight(.semibold)
                    .foregroundStyle(.orange)
                    .padding(.horizontal, 5)
                    .background(Color.orange.opacity(0.15), in: Capsule())
            }
        }
        .font(.caption2)
    }
}
