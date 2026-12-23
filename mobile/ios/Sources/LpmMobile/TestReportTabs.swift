import SwiftUI

/// "N failed", "N passed" and "Output" over a finished test run's sheet, as on the
/// desktop's card. They scroll, so no count gets cut short.
struct TestReportTabs: View {
    let report: TestReport
    @Binding var tab: TestReport.Tab

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 4) {
                ForEach(report.tabs, id: \.tab) { chip($0.label, $0.tab) }
            }
            .padding(.horizontal, 16)
        }
        .padding(.bottom, 10)
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Test results")
    }

    private func chip(_ label: String, _ value: TestReport.Tab) -> some View {
        let on = tab == value
        return Button {
            Haptics.tap()
            tab = value
        } label: {
            Text(label)
                .font(.subheadline.weight(.medium))
                .monospacedDigit()
                .foregroundStyle(on ? value.color : .secondary)
                .padding(.horizontal, 14)
                .frame(height: 32)
                .background(Capsule().fill(on ? Color(.secondarySystemFill) : .clear))
                .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}

private extension TestReport.Tab {
    var color: Color {
        switch self {
        case .failed: return .red
        case .passed: return .green
        case .output: return .primary
        }
    }
}
