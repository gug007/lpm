import Foundation

extension AppModel {
    func wireSignIn(_ c: LpmClient) {
        c.onSignInRequests = { [weak self, weak c] list in
            guard let self, let c, c === self.client else { return }
            self.signin.apply(list)
        }
        c.onAnswerSignIn = { [weak self, weak c] id, error in
            guard let self, let c, c === self.client else { return }
            self.signin.answered(id: id, error: error)
        }
        c.onStopSignins = { [weak self, weak c] changed, error in
            guard let self, let c, c === self.client else { return }
            self.signin.stopped(changed: changed, error: error)
        }
    }
}
