import Foundation

extension AppModel {
    func wireDisk(_ c: LpmClient) {
        c.onDisk = { [weak self, weak c] state in
            guard let self, let c, c === self.client else { return }
            self.disk.apply(state)
        }
        c.onDiskClean = { [weak self, weak c] state, error in
            guard let self, let c, c === self.client else { return }
            self.disk.answered(state, error: error)
        }
    }
}
