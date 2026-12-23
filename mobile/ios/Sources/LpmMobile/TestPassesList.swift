import SwiftUI

/// The tests that passed, or their files with how many each has.
struct TestPassesList: View {
    let report: TestReport

    var body: some View {
        LazyVStack(alignment: .leading, spacing: 8) {
            ForEach(Array(report.passes.enumerated()), id: \.offset) { _, pass in
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text(pass.name).textSelection(.enabled)
                    Spacer(minLength: 0)
                    if let count = pass.count {
                        Text("\(count)").monospacedDigit().foregroundStyle(.secondary)
                    }
                }
                .font(.subheadline)
            }
            if !report.passesNote.isEmpty {
                Text(report.passesNote).font(.footnote).foregroundStyle(.secondary)
            }
        }
        .padding(16)
    }
}
