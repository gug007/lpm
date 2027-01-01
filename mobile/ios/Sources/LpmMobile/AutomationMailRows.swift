import SwiftUI

/// Under the schedule of an automation an email starts: how many emails of the last 30
/// days its search finds, and the newest of them.
struct AutomationMailRows: View {
    @Environment(AppModel.self) private var model
    let job: AutomationJob

    var body: some View {
        Group {
            switch model.automationMail(job) {
            case .checking: note("Checking the last 30 days…")
            case .failed(let reason): note("Couldn't check your recent mail: \(reason)")
            case .found(let mail): found(mail)
            case nil: EmptyView()
            }
        }
    }

    private func note(_ text: String, color: Color = .secondary) -> some View {
        Text(text).font(.footnote).foregroundStyle(color)
    }

    private func found(_ mail: AutomationMail) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            note(mail.headline, color: mail.count == 0 ? .orange : .secondary)
            ForEach(Array(mail.emails.enumerated()), id: \.offset) { _, email in
                VStack(alignment: .leading, spacing: 1) {
                    HStack(alignment: .firstTextBaseline) {
                        Text(email.from.isEmpty ? "Unknown sender" : email.from)
                        Spacer(minLength: 12)
                        Text(email.day()).fixedSize()
                    }
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    Text(email.subject.isEmpty ? "No subject" : email.subject).font(.subheadline)
                }
                .lineLimit(1)
                .accessibilityElement(children: .combine)
            }
        }
    }
}
