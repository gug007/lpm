import SwiftUI

/// Where merging the pull request a create sheet just opened stands.
struct CreatedMerge {
    /// Kept until the sheet closes, also once the CI sheet over it forgot.
    var merged: MergedPullRequest?
    /// GitHub lists a new pull request's checks a moment after it opens, and until
    /// then it looks ready to merge.
    var listing = true
    var showChecks = false
}

/// Merging the pull request a create sheet just opened (the desktop's merge panel
/// under "Pull request #N created"): how its checks stand, opening the CI sheet, then
/// that sheet's merge controls. The sheet keeps it current with `followsCreatedMerge`.
struct GitCreatedMergeSections: View {
    @Environment(AppModel.self) private var model
    let project: Project
    let url: String
    @Binding var state: CreatedMerge
    /// False on a sheet that offers to switch to the base branch itself.
    var offersSwitch = true

    private var site: String { url.contains("/-/merge_requests/") ? "GitLab" : "GitHub" }
    private var checks: GitChecks? { model.gitChecks.checks(project.name, ofPullRequest: url) }

    var body: some View {
        if model.gitChecks.canMerge {
            if let merged = state.merged {
                GitMergedSection(project: project, merged: merged, offersSwitch: offersSwitch)
            } else if let checks, let verdict = checks.verdict {
                Section {
                    checksRow(checks, verdict)
                } footer: {
                    if verdict == .fail {
                        Text("Open the checks to see why, or to have an agent fix it.")
                    }
                }
                GitMergeSection(project: project.name, checks: checks, closable: true)
            } else if state.listing {
                Section {
                    HStack(spacing: 10) {
                        ProgressView().controlSize(.small).frame(width: 22)
                        Text("Asking \(site) which checks will run").foregroundStyle(.secondary)
                    }
                }
            } else if let checks {
                GitMergeSection(project: project.name, checks: checks, closable: true)
            }
        }
    }

    private func checksRow(_ checks: GitChecks, _ verdict: CiCheck.State) -> some View {
        Button { state.showChecks = true } label: {
            HStack(spacing: 10) {
                CiStateIcon(state: verdict).frame(width: 22)
                Text(checks.label).foregroundStyle(.primary)
                Spacer(minLength: 8)
                Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(.tertiary)
            }
        }
        .tint(.primary)
        .accessibilityHint("Shows every check")
    }
}
