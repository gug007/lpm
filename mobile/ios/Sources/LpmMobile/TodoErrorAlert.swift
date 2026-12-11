import SwiftUI

extension View {
    /// Says what the Mac couldn't change. `shown` is false while something over
    /// this view says it instead.
    func todoErrorAlert(_ store: TodosStore, shown: Bool = true) -> some View {
        alert("Couldn't Change the To-do", isPresented: Binding(
            get: { store.error != nil && shown }, set: { if !$0 { store.error = nil } }
        )) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(store.error ?? "")
        }
    }
}
