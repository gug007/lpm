import Foundation

/// Asks the Mac what a start the person tapped would miss, and holds the start
/// while something is. Owned by `AppModel` and reached as `model.startCheck`.
@Observable @MainActor
final class StartCheckStore {
    @ObservationIgnored weak var model: AppModel?
    @ObservationIgnored var anyway = StartAnyway()
    private var client: LpmClient? { model?.client }

    /// The start on screen, waiting.
    var held: HeldStart?
    private(set) var fixing: String?
    private(set) var checking = false
    private(set) var error: String?
    /// A file a fix made, to fill in.
    var opened: FilePreviewTarget?

    @ObservationIgnored private var asking: HeldStart?
    @ObservationIgnored private let timeout = GenerationTimeout<String>()

    /// No answer by then starts the project as it is.
    private static let answerWithin = 1.0
    private static let fixWithin = 15.0

    func begin(_ project: Project, profile: String) {
        guard let client, client.hostFeatures.contains(LpmClient.startCheckFeature), !project.running, !project.isRemote else {
            model?.launch(project.name, profile: profile)
            return
        }
        ask(HeldStart(project: project.name, label: project.label, profile: profile, items: []), client)
    }

    /// The same before one service starts, for the ports it and what it depends on need.
    func begin(_ project: Project, service: String) {
        guard let client, client.hostFeatures.contains(LpmClient.startCheckServiceFeature), !project.isRemote else {
            model?.launchService(project.name, service: service)
            return
        }
        ask(HeldStart(project: project.name, label: project.label, profile: "", service: service, items: []), client)
    }

    private func ask(_ start: HeldStart, _ client: LpmClient) {
        asking = start
        client.checkStart(start.project, profile: start.profile, service: start.service)
        timeout.arm("ask", seconds: Self.answerWithin) { [weak self] in self?.answer(nil) }
    }

    func apply(project: String, profile: String, service: String, items: [StartItem]?) {
        if let asking, asking.project == project, asking.profile == profile, asking.service == service {
            answer(items)
        } else {
            update(project: project, profile: profile, service: service, items: items)
        }
    }

    func applyFix(project: String, profile: String, items: [StartItem]?, open: String?, error: String?) {
        timeout.cancel("fix")
        fixing = nil
        update(project: project, profile: profile, service: "", items: items)
        guard held?.project == project else { return }
        self.error = error
        if let open { opened = FilePreviewTarget(project: project, path: open) }
    }

    private func answer(_ items: [StartItem]?) {
        timeout.cancel("ask")
        guard var start = asking else { return }
        asking = nil
        start.items = unknown(start.project, items ?? [])
        error = nil
        if start.items.isEmpty { launch(start) } else { held = start }
    }

    private func launch(_ start: HeldStart) {
        if start.service.isEmpty {
            model?.launch(start.project, profile: start.profile)
        } else {
            model?.launchService(start.project, service: start.service)
        }
    }

    /// No list means there was no telling, which leaves the one on screen.
    private func update(project: String, profile: String, service: String, items: [StartItem]?) {
        checking = false
        guard let items, held?.project == project, held?.profile == profile, held?.service == service else { return }
        held?.items = unknown(project, items)
    }

    private func unknown(_ project: String, _ items: [StartItem]) -> [StartItem] {
        let known = anyway.known(key(project))
        return items.filter { !known.contains($0.id) }
    }

    private func key(_ project: String) -> String { "\(model?.activeMacId?.uuidString ?? "")/\(project)" }

    func recheck() {
        guard let held else { return }
        client?.checkStart(held.project, profile: held.profile, service: held.service)
    }

    func checkAgain() {
        guard held != nil else { return }
        checking = true
        error = nil
        recheck()
        timeout.arm("check", seconds: 3) { [weak self] in self?.checking = false }
    }

    func fix(_ item: StartItem) {
        guard let held, let client, fixing == nil else { return }
        fixing = item.id
        error = nil
        client.fixStart(held.project, profile: held.profile, id: item.id)
        timeout.arm("fix", seconds: Self.fixWithin) { [weak self] in
            self?.fixing = nil
            self?.error = "The Mac didn't answer."
        }
    }

    /// Starts it, remembering what it was started without.
    func start() {
        guard let held else { return }
        anyway.remember(key(held.project), held.items)
        self.held = nil
        launch(held)
    }

    /// The socket was replaced: nothing in flight can still answer.
    func handleConnectionReset() {
        timeout.cancelAll()
        fixing = nil
        checking = false
        answer(nil)
    }
}
