import Foundation

/// What the Stats screen says of a period with no usage in it, in the desktop's
/// words (`statsEmptyText.ts`).
struct StatsEmptyText: Equatable {
    let title: String
    let body: String
    /// What the button to the longer period says; nil without one.
    var action: String?

    init(days: Int, machine: String, machines: [UsageMachine], earlier: EarlierUsage.Answer, today: Date = Date()) {
        let place = Self.place(machine, machines)
        if days == 0 || earlier == .never {
            let picked = machine != StatsMachines.all && machine != "local"
            title = picked ? "No agent usage yet" : "No local agent usage yet"
            body = "lpm reads token counts from Claude Code and Codex session histories. Usage shows up here after an agent runs \(picked ? place : "in one of your local projects")."
            return
        }
        title = days == 1 ? "No agent usage today" : "No agent usage in the last \(days) days"
        let quiet = "Claude Code and Codex haven't run \(place) since \(Self.since(days, today))."
        guard case .period(let longer) = earlier else {
            body = quiet
            return
        }
        body = "\(quiet) Earlier days are still here."
        action = longer == 0 ? "See all time" : "See the last \(longer) days"
    }

    private static func since(_ days: Int, _ today: Date) -> String {
        guard days > 1, let first = Calendar.current.date(byAdding: .day, value: 1 - days, to: today)
        else { return "midnight" }
        return shortUsageDate(usageDateKey(first))
    }

    private static func place(_ machine: String, _ machines: [UsageMachine]) -> String {
        if machine == "local" || machines.count < 2 { return "in your local projects" }
        if machine == StatsMachines.all { return "in your projects on \(StatsMachines.counted(machines))" }
        return "in the projects on \(machines.first { $0.id == machine }?.name ?? "that computer")"
    }
}
