import Foundation

/// An answer to a request, as it goes to the Mac.
struct GenerateAnswer: Equatable {
    let id: String
    let decision: String
    var prompt: String?
    var key: String?
}

/// The `lpm generate` requests waiting on the live Mac. The Mac owns the list and
/// pushes it whenever it changes; this mirrors it and sends the answers back.
@Observable @MainActor
final class GenerateStore {
    @ObservationIgnored weak var model: AppModel?

    private(set) var requests: [GenerateRequest] = []
    /// The request whose answer is on its way.
    private(set) var answering: String?
    var error: String?
    /// Requests swiped away here; they stay open on the Mac.
    private var setAside: Set<String> = []
    /// Answers sent one at a time: the project's yes comes after the prompts
    /// changed here, since it starts what else the project has waiting.
    @ObservationIgnored private var next: [GenerateAnswer] = []

    /// The requests the sheet shows, those not set aside: the oldest with the
    /// others its agent waits for in the same project.
    var batch: [GenerateRequest] { GenerateRequest.askedTogether(requests.filter { !setAside.contains($0.id) }) }
    var waiting: Int { max(0, requests.count - max(1, batch.count)) }

    // MARK: from the Mac

    func noteReady(features: Set<String>) {
        guard features.contains(LpmClient.generateApprovalFeature) else {
            requests = []
            return
        }
        model?.client?.requestGenerateRequests()
    }

    func apply(_ list: [GenerateRequest]) {
        requests = list
        let open = Set(list.map(\.id))
        setAside.formIntersection(open)
        if let answering, !open.contains(answering) { self.answering = nil }
        sendNext()
    }

    func answered(id: String, error: String?) {
        if answering == id { answering = nil }
        self.error = error
        if error == nil {
            requests.removeAll { $0.id == id }
        } else {
            next = []
        }
        sendNext()
    }

    func handleConnectionReset() {
        answering = nil
        next = []
        error = nil
    }

    // MARK: to the Mac

    func answer(_ request: GenerateRequest, decision: String, prompt: String? = nil, key: String = "") {
        answer([request.answer(decision, prompt: prompt, key: key)])
    }

    func answer(_ answers: [GenerateAnswer]) {
        error = nil
        next = answers
        answering = nil
        sendNext()
    }

    private func sendNext() {
        guard answering == nil, !next.isEmpty else { return }
        let answer = next.removeFirst()
        guard requests.contains(where: { $0.id == answer.id }) else { return sendNext() }
        answering = answer.id
        model?.client?.answerGenerate(id: answer.id, decision: answer.decision, prompt: answer.prompt, key: answer.key)
    }

    func setAside(_ requests: [GenerateRequest]) {
        setAside.formUnion(requests.map(\.id))
    }
}
