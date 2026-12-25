import Foundation

extension AppModel {
    /// Clone a project (folder + config) with the chosen duplicate options. Each new
    /// copy streams in via the projects-changed push; the ones that can't be made are
    /// offered again (`copiesDone`).
    func duplicateProject(_ p: Project, options: DuplicateOptions, runsHere: Bool = false) {
        makeCopies(CopiesRequest(project: p, options: options, runsHere: runsHere))
    }

    func copiesDone(_ reply: DuplicateReply) {
        duplicateProgress = nil
        let asked = reply.reqId.flatMap { copiesAsked.removeValue(forKey: $0) }
        if let message = reply.error ?? reply.warning, let left = CopiesLeft(asked, left: reply.left) {
            if reply.error != nil { Haptics.error() }
            copiesStopped = CopiesStopped(
                title: reply.error == nil ? "Heads up" : "Couldn't complete that", message: message, left: left)
        } else if let error = reply.error {
            actionError = error
        } else if let warning = reply.warning {
            notice = warning
        }
    }

    func resume(_ left: CopiesLeft) {
        switch left {
        case .edit(let request): copiesAgain = request
        case .rest(let request): makeCopies(request)
        }
    }

    private func makeCopies(_ request: CopiesRequest) {
        copiesAsked[request.id] = request
        duplicateProgress = DuplicateProgress(source: request.project.label, done: 0, total: request.options.count)
        client?.duplicateProject(request.project.name, options: request.options.sent(in: request.project), reqId: request.id)
    }
}
