import SwiftUI

/// The limit bar's word that the conversation goes on by itself at the reset, and its
/// Cancel.
struct LimitContinuesRow: View {
    let at: Double
    let now: Double
    let onCancel: () -> Void

    var body: some View {
        HStack(spacing: 8) {
            Text("Continues \(LimitStop.whenWords(at, now: now))")
                .font(.footnote)
                .foregroundStyle(Color.primary.opacity(0.7))
                .frame(maxWidth: .infinity, alignment: .leading)
            Button("Cancel", action: onCancel)
                .font(.footnote.weight(.semibold))
                .foregroundStyle(Color.primary)
                .buttonStyle(.plain)
                .padding(.horizontal, 12)
                .padding(.vertical, 7)
                .background(Color.primary.opacity(0.08), in: RoundedRectangle(cornerRadius: 10))
        }
    }
}
