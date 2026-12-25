import SwiftUI

/// Why the agent asks, in its words, and the page it means to open, so one can be
/// checked against the other. Neither shows when the agent gave nothing beyond the
/// site itself.
struct SignInReasonBox: View {
    let request: SignInRequest

    private var by: Text {
        guard !request.page.isEmpty else { return Text("— \(request.who)") }
        let lead = request.reason.isEmpty ? "To open " : "— \(request.who), to open "
        return Text("\(Text(lead))\(Text(request.page).foregroundStyle(.primary))")
    }

    var body: some View {
        if !request.reason.isEmpty || !request.page.isEmpty {
            VStack(alignment: .leading, spacing: 4) {
                if !request.reason.isEmpty {
                    Text("“\(request.reason)”").frame(maxWidth: .infinity, alignment: .leading)
                }
                by
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            .padding(14)
            .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: 12))
        }
    }
}
