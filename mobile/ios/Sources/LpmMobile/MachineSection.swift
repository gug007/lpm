import Foundation

/// A machine the live Mac connects to — a Linux server or another Mac — as a
/// section of the projects list, in the slot the Mac's own sidebar gives it.
struct MachineSection: Identifiable {
    let machine: RemoteMachine
    let rows: [SidebarRow]
    /// The machine as saved on this phone; nil until it has been added here.
    let record: MacRecord?
    /// Where adding it to this phone stands, while it isn't on it or only opens
    /// through the live Mac.
    let pending: MachineImporter.Status?
    /// Not on this phone, but the live Mac can carry the phone to it.
    let throughMac: Bool
    /// How a machine saved here is doing, until it has listed its projects.
    var note: String? = nil
    /// Why it isn't answering, or only slowly.
    var trouble: MachineTrouble? = nil
    /// When the rows of one that is away were last live.
    var lastSeen: Date? = nil

    var id: String { machine.slug }
    var projectCount: Int { rows.filter { !$0.isChild }.count }
    /// Not connected: its rows are the ones last seen on it.
    var isAway: Bool { trouble != nil && !machine.isConnected }
    /// What to check on it after a wake got no answer.
    var wakeNote: String? {
        trouble == .didntWake ? MachineTrouble.wakeHint(platform: machine.platform) : nil
    }
    var canOpen: Bool { !isAway && (record != nil || throughMac) }
    /// Paired with this phone itself, rather than reached through the live Mac.
    var hasOwnConnection: Bool { record != nil && record?.via == nil }
    /// The step this phone has a button for; the rest are taken on the Mac.
    var step: MachineTrouble.Step? {
        switch trouble?.step {
        case .settings?: return nil
        case .pairAgain?: return hasOwnConnection ? .pairAgain : nil
        case let step: return step
        }
    }
}

/// A machine's projects with each copy right under the project it was made
/// from, the way the Mac's sidebar nests them.
func machineRows(_ projects: [Project]) -> [SidebarRow] {
    let names = Set(projects.map(\.name))
    func hasParent(_ p: Project) -> Bool { !p.parentName.isEmpty && names.contains(p.parentName) }
    var children: [String: [Project]] = [:]
    for p in projects where hasParent(p) {
        children[p.parentName, default: []].append(p)
    }
    var out: [SidebarRow] = []
    var seen = Set<String>()
    func emit(_ p: Project, isChild: Bool) {
        guard seen.insert(p.name).inserted else { return }
        out.append(SidebarRow(project: p, isChild: isChild))
        for child in children[p.name] ?? [] { emit(child, isChild: true) }
    }
    for p in projects where !hasParent(p) { emit(p, isChild: false) }
    for p in projects { emit(p, isChild: true) }
    return out
}

extension AppModel {
    /// The live Mac's machines, each with its projects: the ones it holds now, or
    /// while it is away the ones last seen on it.
    var machineSections: [MachineSection] {
        let pending = Dictionary(machineImporter.rows(macs: macs).map { ($0.machine.slug, $0.status) },
                                 uniquingKeysWith: { a, _ in a })
        // Only a Mac this phone reaches itself can carry it on to another machine.
        let relays = activeRecord?.via == nil
        return machineImporter.machines.filter(\.isListed).map { m in
            let record = machineImporter.record(for: m, macs: macs)
            guard m.isConnected else { return awaySection(m, record: record, pending: pending[m.slug]) }
            return MachineSection(machine: m,
                                  rows: machineRows(m.projects ?? []),
                                  record: record,
                                  pending: pending[m.slug]
                                      ?? (record?.via != nil ? machineImporter.directPairing(m) : nil),
                                  throughMac: record == nil && relays && m.relay,
                                  trouble: awayComputers.trying[m.slug] ?? m.trouble)
        }
    }

    func switchToMachine(_ section: MachineSection) {
        guard let record = section.record ?? recordThroughLiveMac(section, saving: true) else { return }
        pendingNotificationTarget = nil
        switchTo(record)
    }

    /// The entry that opens one of the live Mac's machines through it. Switching
    /// to it saves it the first time, and like a machine added here it reads as
    /// it does in that Mac's sidebar.
    func recordThroughLiveMac(_ section: MachineSection, saving: Bool) -> MacRecord? {
        guard section.throughMac, let mac = activeRecord else { return nil }
        let via = MacVia(macId: mac.localId, slug: section.machine.slug)
        if let saved = macs.first(where: { $0.via == via }) { return saved }
        let m = section.machine
        let record = MacRecord(localId: UUID(), serverId: m.serverId, name: m.name, customName: m.name,
                               hosts: [], port: mac.port, platform: m.platform, via: via)
        if saving {
            macs.append(record)
            persistMacs()
        }
        return record
    }

    /// The Mac a machine opened through another one goes through.
    func viaMac(of record: MacRecord) -> MacRecord? {
        guard let via = record.via else { return nil }
        return macs.first { $0.localId == via.macId }
    }
}
