import Foundation

/// The Stats screen opens where it was left. Demo Mode has nothing to remember.
extension AppModel {
    private var statsMac: String? { demoMode ? nil : activeMacId?.uuidString }

    func openStats() {
        guard let mac = statsMac else { return loadStats(days: statsDays) }
        let choice = StatsChoice.load()
        statsMachineRemembered = true
        loadStats(days: choice.days, machine: choice.machine(on: mac))
    }

    func pickStats(days: Int) {
        loadStats(days: days)
        guard statsMac != nil else { return }
        var choice = StatsChoice.load()
        choice.days = days
        choice.save()
    }

    func pickStats(machine: String) {
        statsMachineRemembered = false
        loadStats(days: statsDays, machine: machine)
        guard let mac = statsMac else { return }
        var choice = StatsChoice.load()
        choice.pick(machine: machine, on: mac)
        choice.save()
    }

    /// A remembered computer that can't be read gives way to all of them together,
    /// and stays the choice for when it's back.
    func showAllStatsInstead() -> Bool {
        guard statsMachineRemembered, statsMachine != StatsMachines.all else { return false }
        loadStats(days: statsDays, machine: StatsMachines.all)
        return true
    }
}
