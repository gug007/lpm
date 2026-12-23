import Foundation

/// The Viewed marks on a pull request's files, kept while the app runs as the ones in
/// Changes are. A push that changes a file takes its mark away.
extension PrReviewStore {
    func isViewed(_ key: PrKey, _ file: PrFile) -> Bool {
        viewed[key]?[file.path] == contents(key, file)
    }

    func changedSinceViewed(_ key: PrKey, _ file: PrFile) -> Bool {
        viewed[key]?[file.path] != nil && !isViewed(key, file)
    }

    func toggleViewed(_ key: PrKey, _ file: PrFile) {
        viewed[key, default: [:]][file.path] = isViewed(key, file) ? nil : contents(key, file)
    }

    private func contents(_ key: PrKey, _ file: PrFile) -> String {
        file.contents ?? filesCommit[key] ?? ""
    }
}
