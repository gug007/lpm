import Foundation

/// The Mac's answer about a copy's setup or its merge into the original.
enum CopyWorkReply {
    case output(project: String, text: String?)
    case more(project: String)
    case stopped(project: String, error: String?)
    case merge(project: String, CopyMerge?)
    case merged(project: String, error: String?, conflicts: Bool)
}

/// What sets the live Mac's copies up, and what merging one into its original would
/// bring, reached as `model.copyWork`.
@Observable @MainActor
final class CopyWorkStore {
    @ObservationIgnored weak var model: AppModel?

    /// What a setup printed so far, by copy.
    private(set) var output: [String: String] = [:]
    private(set) var stopping: Set<String> = []
    private(set) var merges: [String: CopyMerge] = [:]
    private(set) var merging: Set<String> = []
    /// How the last merge ended, by copy, until it's been read.
    var outcomes: [String: CopyMergeOutcome] = [:]
    /// The copies whose output is on screen.
    @ObservationIgnored private var reading: Set<String> = []

    private func offers(_ feature: String) -> Bool { model?.client?.hostFeatures.contains(feature) == true }
    var canReadSetup: Bool { offers(LpmClient.copySetupFeature) }
    var canMerge: Bool { offers(LpmClient.copyMergeFeature) }

    /// The Mac says once after each reading that there is more.
    func read(_ copy: String) {
        reading.insert(copy)
        model?.client?.requestCopySetupOutput(project: copy)
    }

    func stopReading(_ copy: String) { reading.remove(copy) }

    func stop(_ copy: String) {
        Haptics.tap()
        stopping.insert(copy)
        model?.client?.stopCopySetup(project: copy)
    }

    func look(_ copy: String) {
        guard canMerge else { return }
        model?.client?.requestCopyMerge(project: copy)
    }

    /// What merging `copy` would bring, with the files left behind as Git lists them now.
    func merge(of copy: String) -> CopyMerge? {
        var merge = merges[copy]
        if let snapshot = model?.git.snapshots[copy] { merge?.uncommitted = Set(snapshot.files.map(\.path)).count }
        return merge
    }

    func merge(_ copy: String) {
        guard merging.insert(copy).inserted else { return }
        Haptics.tap()
        model?.client?.mergeCopy(project: copy)
    }

    /// A setup that is over leaves nothing behind.
    func projectsChanged(_ projects: [Project]) {
        let running = Set(projects.filter { $0.setup != nil }.map(\.name))
        stopping.formIntersection(running)
        output = output.filter { running.contains($0.key) || reading.contains($0.key) }
    }

    /// No answer to either comes once the Mac is gone.
    func handleConnectionReset() {
        merging = []
        stopping = []
    }

    func apply(_ reply: CopyWorkReply) {
        switch reply {
        case .output(let copy, let text):
            if let text { output[copy] = text }
        case .more(let copy):
            if reading.contains(copy) { read(copy) }
        case .stopped(let copy, let error):
            guard let error else { return }
            stopping.remove(copy)
            model?.actionError = error
        case .merge(let copy, let merge):
            merges[copy] = merge
        case .merged(let copy, let error, let conflicts):
            merging.remove(copy)
            ended(copy, error: error, conflicts: conflicts)
        }
    }

    private func ended(_ copy: String, error: String?, conflicts: Bool) {
        let project = model?.projects.first { $0.name == copy }
        if conflicts {
            outcomes[copy] = .conflicts
        } else if let error {
            outcomes[copy] = .failed(error)
        } else {
            Haptics.success()
            outcomes[copy] = .merged(stays: merge(of: copy)?.stays(project?.copyItem ?? "copy"))
        }
        if let original = project?.parentName { model?.git.load(original) }
        look(copy)
    }
}

extension Project {
    var copyItem: String { worktree ? "worktree" : "copy" }
}

extension AppModel {
    func wireCopyWork(_ c: LpmClient) {
        c.onCopyWork = { [weak self, weak c] reply in
            guard let self, let c, c === self.client else { return }
            self.copyWork.apply(reply)
        }
    }

    /// Says why `name` can't start yet, when it can't: its folder is gone, or it's a
    /// copy that has to be set up first.
    func startHeld(_ name: String) -> Bool {
        guard let project = projects.first(where: { $0.name == name }), project.startWaits else { return false }
        notice = project.folderGone.map(FolderGone.text)
            ?? "\(project.label) is still being set up. Start it once that's done."
        return true
    }
}
