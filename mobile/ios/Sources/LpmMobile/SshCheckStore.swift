import Foundation

/// Has the Mac try an SSH project's login and folder before it is added, so a
/// typing mistake is fixed in the form (the desktop's useSshCheck.ts).
@Observable @MainActor
final class SshCheckStore {
    @ObservationIgnored weak var model: AppModel?

    private(set) var checking = false
    private(set) var fault: SshFault?
    private(set) var question: SshQuestion?
    /// The fault is being told, over the form it marks.
    var tellingFault = false

    @ObservationIgnored private var asked: (id: String, ssh: SshTarget, add: () -> Void)?
    @ObservationIgnored private let timeout = GenerationTimeout<String>()
    /// The Mac gives a server 25 seconds.
    private static let limit: Double = 40

    /// Adds the project once the Mac got in. A Mac that can't try it adds it as it is.
    func run(_ ssh: SshTarget, trustHost: Bool = false, then add: @escaping () -> Void) {
        clear()
        guard let client = model?.client, client.hostFeatures.contains(LpmClient.checkSshProjectFeature) else {
            return add()
        }
        let id = UUID().uuidString
        asked = (id, ssh, add)
        checking = true
        client.checkSshProject(reqId: id, ssh: ssh, trustHost: trustHost)
        timeout.arm(id, seconds: Self.limit) { [weak self] in
            self?.settle(id, .fault(SshFault(field: nil, words: "The Mac didn't respond. Try again.")))
        }
    }

    func settle(_ id: String, _ answer: SshCheckAnswer) {
        guard let asked, asked.id == id, checking else { return }
        timeout.cancel(id)
        checking = false
        switch answer {
        case .good: asked.add()
        case .fault(let fault):
            self.fault = fault
            tellingFault = true
        case .question(let question): self.question = question
        }
    }

    /// Asks again, now that the person trusts the server.
    func trust() {
        guard let asked else { return }
        run(asked.ssh, trustHost: true, then: asked.add)
    }

    /// Adds it without another try, for a server that is just off.
    func addAnyway() {
        let add = asked?.add
        clear()
        add?()
    }

    /// What the server said is about the fields it was asked with.
    func keep(for ssh: SshTarget) {
        if asked?.ssh != ssh { clear() }
    }

    func clear() {
        if let asked { timeout.cancel(asked.id) }
        asked = nil
        checking = false
        fault = nil
        question = nil
        tellingFault = false
    }
}
