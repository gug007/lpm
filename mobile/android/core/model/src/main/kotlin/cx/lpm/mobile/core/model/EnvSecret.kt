package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * An environment value that says where a secret is kept instead of holding it, as the
 * desktop's envSecret.ts reads it. [place] is "Dev › Stripe › secret key".
 */
data class EnvSecret(val store: Store, val place: String) {
    enum class Store(val scheme: String) {
        OnePassword("op://"),
        Keychain("keychain://")
    }

    companion object {
        fun of(value: String): EnvSecret? {
            val text = value.trimmingWhitespace()
            val store = Store.entries.firstOrNull { text.startsWith(it.scheme) } ?: return null
            val path = text.removePrefix(store.scheme)
                .let { if (store == Store.OnePassword) it.substringBefore('?') else it }
            val parts = path.split("/").map { it.trimmingWhitespace() }.filter { it.isNotEmpty() }
            return EnvSecret(store, parts.joinToString(" › "))
        }

        /** Whether a field's new text came from the keyboard, not from a paste. */
        fun isTyped(new: String, old: String): Boolean = new.length <= old.length + 1

        /** Named after the project as well, so two projects' DATABASE_URL stay two secrets. */
        fun keychainReference(project: String, key: String): String {
            val folder = if (project.isEmpty()) "" else "$project/"
            return Store.Keychain.scheme + folder + key.trimmingWhitespace()
        }
    }
}

/** Where the computer a project runs on can keep secrets: "macos", "windows" or "linux". */
data class EnvSecretStores(val keychain: String = "macos", val onePassword: Boolean = true) {
    companion object {
        fun parse(o: JsonObject) = EnvSecretStores(
            keychain = o.string("keychain") ?: "macos",
            onePassword = o.bool("onePassword") != false
        )
    }
}

/**
 * Whether a reference leads to a secret: "found", "missing", "locked", "noTool", "failed",
 * or "unknown" for one in 1Password nobody asked about yet.
 */
data class EnvSecretState(val state: String, val message: String = "") {
    val isFound: Boolean get() = state == "found"

    companion object {
        fun parse(o: JsonObject) =
            EnvSecretState(o.string("state") ?: "unknown", o.string("message").orEmpty())
    }
}

data class OnePasswordItem(
    val id: String,
    val title: String,
    val vault: String,
    val vaultId: String
) {
    companion object {
        fun parse(o: JsonObject): OnePasswordItem? = OnePasswordItem(
            id = o.string("id") ?: return null,
            title = o.string("title") ?: return null,
            vault = o.string("vault").orEmpty(),
            vaultId = o.string("vaultId").orEmpty()
        )
    }
}

data class OnePasswordField(
    val label: String,
    val section: String,
    val reference: String,
    val secret: Boolean
) {
    companion object {
        fun parse(o: JsonObject): OnePasswordField? = OnePasswordField(
            label = o.string("label") ?: return null,
            section = o.string("section").orEmpty(),
            reference = o.string("reference") ?: return null,
            secret = o.bool("secret") == true
        )
    }
}
