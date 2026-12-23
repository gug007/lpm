import SwiftUI

struct TestFailureRow: View {
    let failure: TestReport.Failure
    var onOpen: ((TestReport.Failure) -> Void)?

    private var place: String { failure.place }

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text(failure.name).font(.subheadline.weight(.medium)).textSelection(.enabled)
                Spacer(minLength: 0)
                if !failure.tag.isEmpty {
                    Text(failure.tag).font(.caption).foregroundStyle(.secondary)
                }
            }
            if !place.isEmpty {
                if let onOpen {
                    Button { onOpen(failure) } label: {
                        Text(place)
                            .font(.system(.caption, design: .monospaced))
                            .multilineTextAlignment(.leading)
                            .padding(.vertical, 6)
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(.borderless)
                    .tint(.blue)
                } else if place != failure.name {
                    Text(place)
                        .font(.system(.caption, design: .monospaced))
                        .foregroundStyle(.secondary)
                        .textSelection(.enabled)
                }
            }
            if !failure.message.isEmpty {
                Text(failure.message)
                    .font(.system(.caption, design: .monospaced))
                    .foregroundStyle(.secondary)
                    .textSelection(.enabled)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.vertical, 10)
    }
}
