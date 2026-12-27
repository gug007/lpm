import Foundation

/// Showing the unchanged lines a file's diff leaves out, on the Changes screen.
extension GitReviewStore {
    /// A tap on one of the gaps of the file's diff as `shown`: its lines come back into it.
    func openGap(_ gap: DiffGap, _ project: String, path: String, in shown: ParsedDiff) {
        let key = diffKey(project, path)
        guard let diff = diffs[key]?.diff, let last = shown.lines.last else { return }
        gaps.open(gap, key: key, last: last.newNumber ?? 0, fetch: { readFile(project, path: path) }, show: {
            [weak self] in self?.build(key, path: path, diff: diff)
        })
    }

    /// What's left out below the file's last change, when there's anything to show.
    func gapBelow(_ project: String, path: String, in parsed: ParsedDiff) -> DiffGap? {
        let key = diffKey(project, path)
        guard diffs[key]?.truncated == false else { return nil }
        return parsed.gapBelow(total: gaps.total(key))
    }

    /// A new diff came for the file: built at once, with the gaps opened in the last one
    /// still open when the file's new text comes soon enough.
    func refreshGaps(_ project: String, path: String, diff: String) {
        let key = diffKey(project, path)
        gaps.refresh(key, fetch: { readFile(project, path: path) }, show: { [weak self] in
            self?.build(key, path: path, diff: diff)
        })
    }

    func applyFile(_ project: String, path: String, text: String?) {
        for scope in GitExtrasStore.reviewKeys(project) {
            gaps.apply(diffKey(scope, path), text: text)
        }
    }

    private func build(_ key: String, path: String, diff: String) {
        buildParsedDiff(key: key, diff: diff, ext: (path as NSString).pathExtension)
    }

    private func readFile(_ project: String, path: String) {
        model?.client?.readFile(project: GitExtrasStore.reviewedProject(project), path: path)
    }
}
