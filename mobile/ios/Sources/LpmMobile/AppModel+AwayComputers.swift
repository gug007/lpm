import Foundation

/// Another computer in the projects list that isn't answering: it keeps its
/// section, with why, the one step that may bring it back, and the projects this
/// phone last saw on it.
extension AppModel {
    /// The live Mac's machine `m` while that Mac isn't connected to it.
    func awaySection(_ m: RemoteMachine, record: MacRecord?, pending: MachineImporter.Status?) -> MachineSection {
        awaySection(m, key: activeRecord?.serverId.map { AwayComputers.key(source: $0, slug: m.slug) },
                    record: record, pending: pending, trouble: m.trouble)
    }

    /// A machine paired with this phone while its own connection isn't up. The
    /// projects `told` by the live Mac stand in while this phone never saw them.
    func awaySection(_ mac: MacRecord, failure: String?, told: [Project]) -> MachineSection {
        awaySection(RemoteMachine(record: mac, projects: nil, connected: false), key: AwayComputers.key(mac),
                    record: mac, pending: nil,
                    trouble: MachineTrouble(failure: failure, wakes: mac.wake?.isEmpty == false), told: told)
    }

    private func awaySection(_ m: RemoteMachine, key: String?, record: MacRecord?,
                             pending: MachineImporter.Status?, trouble: MachineTrouble?,
                             told: [Project] = []) -> MachineSection {
        let seen = key.flatMap { awayComputers.seen[$0] }
        let projects = seen?.projects ?? told.map(AwayComputers.SeenProject.init)
        return MachineSection(machine: m, rows: machineRows(projects.map(\.project)), record: record,
                              pending: pending, throughMac: false,
                              trouble: awayComputers.trying[m.slug] ?? trouble,
                              lastSeen: seen?.projects.isEmpty == false ? seen?.at : nil)
    }

    /// Whether the step a section names can be pressed here: one for a machine of
    /// the live Mac's is taken by that Mac, so only while it's connected.
    func canTake(_ step: MachineTrouble.Step, on section: MachineSection) -> Bool {
        section.hasOwnConnection || link.isReady
    }

    func take(_ step: MachineTrouble.Step, on section: MachineSection) {
        let id = section.id
        guard canTake(step, on: section) else { return }
        if section.hasOwnConnection, let mac = section.record {
            switch step {
            case .wake: wakeSavedMac(mac, section: id)
            case .reconnect:
                awayComputers.start(.connecting, on: id)
                machineFeeds.redial(mac.localId)
            case .pairAgain: repairMac(mac.localId, reason: repairReason(mac))
            case .settings: break
            }
        } else if step == .wake || step == .reconnect {
            awayComputers.start(step == .wake ? .waking : .connecting, on: id)
            client?.requestMachineStep(slug: section.machine.slug, step: step)
        }
    }

    private func repairReason(_ mac: MacRecord) -> RepairReason {
        switch machineFeeds.feeds[mac.localId]?.failure {
        case LpmClient.identityChangedError?: return .identity
        case LpmClient.revokedError?: return .removed
        default: return .notRecognized
        }
    }
}
