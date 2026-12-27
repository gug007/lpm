import SwiftUI

/// A search field that's always in sight, only where there is something to search.
struct OptionalSearchField: ViewModifier {
    let shown: Bool
    @Binding var query: String
    let prompt: LocalizedStringKey

    func body(content: Content) -> some View {
        if shown {
            content
                .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: prompt)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
        } else {
            content
        }
    }
}
