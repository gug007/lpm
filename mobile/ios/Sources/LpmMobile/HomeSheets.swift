import SwiftUI

/// The sheets that can come up on any tab: Talk, and "Add a Mac", which a pairing
/// link opens too.
struct HomeSheets: ViewModifier {
    @Environment(AppModel.self) private var model

    func body(content: Content) -> some View {
        content
            .modifier(TalkSheetPresenter())
            .sheet(isPresented: Binding(get: { model.disk.sheetOpen }, set: { model.disk.sheetOpen = $0 })) {
                DiskFreeSheet().environment(model)
            }
            .sheet(isPresented: Binding(get: { model.addingMac }, set: { model.addingMac = $0 }),
                   onDismiss: { model.cancelAddMac() }) {
                NavigationStack {
                    PairingView(onCancel: { model.addingMac = false })
                        .navigationBarTitleDisplayMode(.inline)
                }
            }
    }
}
