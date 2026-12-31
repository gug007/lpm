import SwiftUI

/// The saved login the Mac would type in, on a sign-in request: its account, a menu
/// of the others the project may use for the site, Always for the project, and a
/// field for a new password once the site refused the saved one.
struct SignInLoginBox: View {
    let login: SignInLogin
    let accounts: [SignInLogin]
    let project: String
    let macName: String
    let busy: Bool
    @Binding var picked: String?
    @Binding var always: Bool
    @Binding var password: String
    let onSubmit: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 10) {
                Image(systemName: "key").foregroundStyle(.secondary).accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    account
                    Text(login.source(mac: macName)).font(.footnote).foregroundStyle(.secondary)
                }
                Spacer(minLength: 0)
                if login.sensitive {
                    Text("Email or money")
                        .font(.caption.weight(.medium))
                        .foregroundStyle(.orange)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 2)
                        .background(Color.orange.opacity(0.14), in: Capsule())
                }
            }
            if login.wrongPassword {
                SecureField("New password", text: $password)
                    .textContentType(.password)
                    .submitLabel(.send)
                    .onSubmit(onSubmit)
                    .padding(12)
                    .background(Color(.tertiarySystemBackground), in: RoundedRectangle(cornerRadius: 10))
                    .disabled(busy)
            } else if login.canFill && !login.faceID && !login.shared {
                Toggle("Always allow for \(project)", isOn: $always)
                    .font(.subheadline)
                    .disabled(busy)
                if always && login.sensitive {
                    Label(
                        "This account can reach your email, money or other accounts. Any agent in \(project) could then sign in to it with no one watching.",
                        systemImage: "exclamationmark.triangle"
                    )
                    .font(.footnote)
                    .foregroundStyle(.orange)
                }
            }
        }
        .padding(14)
        .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: 12))
    }

    @ViewBuilder private var account: some View {
        if accounts.count > 1 {
            Menu {
                Picker("Sign in with", selection: pick) {
                    ForEach(accounts, id: \.id) { account in
                        VStack {
                            Text(account.username)
                            Text(account.about(project: project))
                        }
                        .tag(account.id)
                    }
                }
            } label: {
                HStack(spacing: 4) {
                    Text(login.username).lineLimit(1)
                    Image(systemName: "chevron.up.chevron.down").font(.caption2).foregroundStyle(.secondary)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .disabled(busy)
            .accessibilityLabel("Account: \(login.username)")
        } else {
            Text(login.username).lineLimit(1)
        }
    }

    private var pick: Binding<String> {
        Binding(get: { login.id }, set: { id in
            guard id != login.id else { return }
            picked = id
            always = false
            password = ""
        })
    }
}
