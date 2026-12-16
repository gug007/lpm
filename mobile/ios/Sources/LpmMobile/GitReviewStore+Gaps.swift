import Foundation

/// Showing the unchanged lines a file's diff leaves out, on the Changes screen.
extension GitReviewStore {
    /// A tap on one of the file's gaps: its lines come back into the diff.
    func openGap(_ gap: DiffGap, _ project: String, path: String) {
        let key = diffKey(project, path)
        guard let diff = diffs[key]?.diff, let last = parsedDiff(project, path: path)?.lines.last else { return }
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
        for scope in [project, GitExtrasStore.branchKey(project)] {
            gaps.apply(diffKey(scope, path), text: text)
        }
    }

    private func build(_ key: String, path: String, diff: String) {
        buildParsedDiff(key: key, diff: diff, ext: (path as NSString).pathExtension)
    }

    private func readFile(_ project: String, path: String) {
        model?.client?.readFile(project: GitExtrasStore.branchProject(project) ?? project, path: path)
    }
}
