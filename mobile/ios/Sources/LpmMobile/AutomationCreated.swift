import SwiftUI

/// An automation just made here, named until the list has it.
struct AutomationCreated: Equatable, Identifiable {
    let id: String
    let name: String
}

/// "Created. First run today at 9:00 AM." with a button to try it right away. It
/// leaves by itself.
private struct AutomationCreatedNotice: ViewModifier {
    private static let visibleFor: Duration = .seconds(12)
    private static let shape = RoundedRectangle(cornerRadius: 18, style: .continuous)

    @Environment(AppModel.self) private var model

    func body(content: Content) -> some View {
        content
            .overlay(alignment: .bottom) {
                if let created = model.automationCreated {
                    let job = model.automations.first { $0.id == created.id }
                    notice(created, job)
                        .id(created.id)
                        .transition(.opacity.combined(with: .offset(y: 8)))
                        .task(id: created.id) {
                            UIAccessibility.post(notification: .announcement, argument: "\(created.name). Created")
                            try? await Task.sleep(for: Self.visibleFor)
                            if !Task.isCancelled, model.automationCreated == created { model.automationCreated = nil }
                        }
                }
            }
            .animation(.easeOut(duration: 0.2), value: model.automationCreated)
            .onDisappear { model.automationCreated = nil }
    }

    private func notice(_ created: AutomationCreated, _ job: AutomationJob?) -> some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text(created.name).font(.footnote.weight(.semibold)).lineLimit(1)
                Text(automationCreatedText(job, known: model.automationMachines))
                    .font(.caption)
                    .foregroundStyle(.white.opacity(0.75))
                    .lineLimit(3)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            if let job, job.valid, job.canRunNow {
                Button {
                    Haptics.tap()
                    model.automationCreated = nil
                    if !job.running { model.runAutomation(job) }
                } label: {
                    Text("Run now")
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(.black)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 6)
                        .background(.white, in: Capsule())
                        .fixedSize()
                }
                .buttonStyle(.plain)
            }
        }
        .foregroundStyle(.white)
        .padding(.leading, 14)
        .padding(.trailing, 8)
        .padding(.vertical, 8)
        .background(.black.opacity(0.85), in: Self.shape)
        .overlay(Self.shape.strokeBorder(.white.opacity(0.15)))
        .environment(\.colorScheme, .dark)
        .padding(.horizontal, 16)
        .padding(.bottom, 12)
    }
}

/// What a new automation does next, for the notice that it was made.
func automationCreatedText(_ job: AutomationJob?, known: [AutomationMachine], now: Date = Date()) -> String {
    guard let job else { return "Created" }
    if job.scheduleMode == "manual" { return "Created. Runs only when you start it." }
    if let pause = job.pauseNow {
        let until = pause.untilText(now: now)
        return "Created. Automations are paused\(until.isEmpty ? "" : " \(until)")."
    }
    if job.scheduleMode == "event" {
        let when = automationScheduleText(job)
        return "Created. Runs \(when.prefix(1).lowercased())\(when.dropFirst())."
    }
    guard let next = AutomationNextRun(job, known: known) else { return "Created" }
    return "Created. First run \(automationDayInSentence(next.onClock(now: now)))."
}

/// "today at 9:00 AM": a day's name keeps its capital, "Today" and "Tomorrow" don't.
func automationDayInSentence(_ when: String) -> String {
    for day in ["Today", "Tomorrow"] where when.hasPrefix(day) {
        return day.lowercased() + when.dropFirst(day.count)
    }
    return when
}

extension View {
    func automationCreatedNotice() -> some View { modifier(AutomationCreatedNotice()) }
}
