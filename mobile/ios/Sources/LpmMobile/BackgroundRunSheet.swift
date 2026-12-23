import SwiftUI

/// Live output for a headless background action run, polled from the Mac every 2s
/// while it runs (mirrors AutomationDetailView's live-output loop). Shows the
/// streaming log, a status pill, and a Stop control — the mobile counterpart of the
/// desktop's background-run toast.
struct BackgroundRunSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let run: BackgroundRunInfo
    /// The tab picked by hand; until then the run's outcome decides.
    @State private var picked: TestReport.Tab?
    @State private var preview: FilePreviewTarget?

    private var snapshot: ActionBgOutput? { model.backgroundRuns[run.runId] }
    private var startError: String? { model.backgroundRunErrors[run.runId] }
    // The model pruned the run (the Mac reaped it) — terminal, stop polling.
    private var reaped: Bool { model.backgroundRunInfo[run.runId] == nil }
    // Until the first poll returns (snapshot nil) a just-started run is treated as
    // running so the poll loop kicks in; a rejected start or a reap is terminal.
    private var running: Bool { startError == nil && !reaped && (snapshot?.running ?? true) }
    private var text: String { snapshot?.text ?? "" }
    private var tests: TestReport? { snapshot?.tests }
    private var tab: TestReport.Tab {
        picked ?? tests?.openingTab(success: snapshot?.success == true) ?? .output
    }
    // Only once the Mac has the run, so it has something to wait on.
    private var tells: Bool { model.tellWhen.available && !reaped && snapshot?.running == true }

    var body: some View {
        NavigationStack {
            content
                .safeAreaInset(edge: .top, spacing: 0) {
                    VStack(spacing: 0) {
                        statusBar
                        if tells { TellWhenRunRow(run: run) }
                        if let tests {
                            TestReportTabs(report: tests, tab: Binding(get: { tab }, set: { picked = $0 }))
                                .background(.bar)
                        }
                    }
                }
                .navigationTitle(run.label)
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("Close") { dismiss() }
                    }
                    ToolbarItem(placement: .confirmationAction) {
                        if running {
                            Button("Stop", role: .destructive) { model.cancelBackgroundRun(run.runId) }
                        }
                    }
                }
        }
        .presentationDetents([.medium, .large])
        .presentationBackground(Color(.systemBackground))
        .preferredColorScheme(.dark)
        .sheet(item: $preview) { FilePreviewSheet(target: $0).environment(model) }
        .task { model.loadBackgroundRunOutput(project: run.project, runId: run.runId) }
        .task(id: running) {
            guard running else { return }
            while !Task.isCancelled {
                model.loadBackgroundRunOutput(project: run.project, runId: run.runId)
                try? await Task.sleep(nanoseconds: 2_000_000_000)
            }
        }
    }

    @ViewBuilder private var content: some View {
        if let tests, tab == .failed {
            ScrollView { TestFailuresList(report: tests, onOpen: opensFiles ? open : nil) }
        } else if let tests, tab == .passed {
            ScrollView { TestPassesList(report: tests) }
        } else {
            output
        }
    }

    private var output: some View {
        FollowingScrollView(follow: text) {
            VStack(alignment: .leading, spacing: 0) {
                if text.isEmpty {
                    HStack(spacing: 8) {
                        if running { ProgressView().controlSize(.small) }
                        Text(running ? "Waiting for output…" : "No output.")
                            .foregroundStyle(.secondary)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding()
                } else {
                    LogText(text: text)
                        .padding()
                }
            }
        }
    }

    // An SSH project's files are on another machine, which the preview can't reach.
    private var opensFiles: Bool { model.projects.first { $0.name == run.project }?.isRemote != true }

    private func open(_ failure: TestReport.Failure) {
        preview = FilePreviewTarget(project: run.project, paths: failure.paths(from: snapshot?.cwd ?? ""),
                                    line: failure.line ?? 0)
    }

    private var statusBar: some View {
        HStack(spacing: 8) {
            Circle().fill(statusColor).frame(width: 8, height: 8)
            Text(statusText).font(.subheadline.weight(.medium)).lineLimit(1)
            Spacer(minLength: 8)
            if running { ProgressView().controlSize(.small) }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 10)
        .background(.bar)
    }

    private var statusColor: Color {
        if startError != nil { return .red }
        guard let s = snapshot else { return reaped ? .secondary : .blue }
        if s.running { return reaped ? .secondary : .blue }
        if s.error == "cancelled" { return .orange }
        return s.success ? .green : .red
    }
    private var statusText: String {
        if let startError { return startError }
        guard let s = snapshot else { return reaped ? "This run is no longer available." : "Starting…" }
        if s.running { return reaped ? "This run is no longer available." : "Running" }
        if s.error == "cancelled" { return "Stopped" }
        // The tests listed below say why; the error is only the end of the output.
        if !s.success { return s.error.isEmpty || s.tests?.failures.isEmpty == false ? "Failed" : s.error }
        return "Done"
    }
}
