import SwiftUI

/// What the sheet over the app holds: one request, or everything one agent waits
/// for in one project. It keeps the last of them while it closes.
struct GenerateSheet: View {
    @Environment(AppModel.self) private var model
    @State private var shown: [GenerateRequest]

    init(requests: [GenerateRequest]) { _shown = State(initialValue: requests) }

    var body: some View {
        Group {
            if shown.count > 1 {
                GenerateBatchSheet(requests: shown)
            } else if let request = shown.first {
                GenerateRequestSheet(request: request).id(request.id)
            }
        }
        .onChange(of: model.generate.batch) { _, batch in
            if batch.first?.sheetKey == shown.first?.sheetKey { shown = batch }
        }
    }
}

/// Shows the live Mac's oldest waiting `lpm generate` requests over whatever is
/// open, another sheet included. Swiping them away leaves them waiting on the Mac.
struct GenerateSheets: ViewModifier {
    @Environment(AppModel.self) private var model
    @State private var presenter = TopSheetPresenter()

    func body(content: Content) -> some View {
        content
            .onChange(of: model.generate.batch.first?.sheetKey, initial: true) { _, _ in show() }
            .onDisappear { presenter.dismiss() }
    }

    private func show() {
        let batch = model.generate.batch
        guard !batch.isEmpty else { return presenter.dismiss() }
        presenter.present(GenerateSheet(requests: batch).environment(model)) { [model] in
            model.generate.setAside(model.generate.batch)
        }
    }
}
