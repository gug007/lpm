import SwiftUI

/// The tests that failed: each one's name, its place in the code and what it said.
struct TestFailuresList: View {
    let report: TestReport
    /// Opens a failure's file; nil where the phone can't get to it.
    var onOpen: ((TestReport.Failure) -> Void)?

    var body: some View {
        LazyVStack(alignment: .leading, spacing: 0) {
            ForEach(Array(report.failures.enumerated()), id: \.offset) { i, failure in
                if i > 0 { Divider() }
                TestFailureRow(failure: failure, onOpen: onOpen)
            }
            if !report.failuresNote.isEmpty {
                Text(report.failuresNote).font(.footnote).foregroundStyle(.secondary).padding(.top, 4)
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 8)
    }
}
