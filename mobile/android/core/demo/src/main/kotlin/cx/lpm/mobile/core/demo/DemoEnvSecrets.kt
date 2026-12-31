package cx.lpm.mobile.core.demo

import cx.lpm.mobile.core.model.EnvSecret

private class VaultField(val label: String, val secret: Boolean, val section: String = "")

private class VaultItem(val title: String, val fields: List<VaultField>) {
    val vault = "Dev"
}

private val vault = listOf(
    VaultItem(
        "AWS",
        listOf(VaultField("access key id", false), VaultField("secret access key", true))
    ),
    VaultItem(
        "Postgres",
        listOf(VaultField("username", false), VaultField("password", true), VaultField("url", true))
    ),
    VaultItem(
        "Stripe",
        listOf(
            VaultField("publishable key", false),
            VaultField("secret key", true),
            VaultField("secret key", true, "Live")
        )
    )
)

/** Demo Mode's 1Password and Keychain, for the service editor's secrets (iOS `DemoEnvSecrets`). */
internal fun DemoServer.registerEnvSecretHandlers() {
    register("envSecrets") { o ->
        val ask = o["ask"] == true
        val states = o.strings("values").orEmpty().mapNotNull { value ->
            EnvSecret.of(value)?.let { value to secretState(value, it, ask) }
        }.toMap()
        val stores = mapOf("keychain" to "macos", "onePassword" to true)
        answer(o, mapOf("stores" to stores, "states" to states), after = if (ask) 0.6 else 0.1)
    }
    register("envSecretSave") { o ->
        val reference = o.string("reference") ?: return@register
        world.keptSecrets += reference
        answer(o, mapOf("reference" to reference), after = 0.2)
    }
    register("onePasswordItems") { o ->
        val items = vault.map {
            mapOf("id" to it.title, "title" to it.title, "vault" to it.vault, "vaultId" to it.vault)
        }
        answer(o, mapOf("items" to items), after = 0.4)
    }
    register("onePasswordFields") { o ->
        val title = o.string("item").orEmpty()
        answer(o, mapOf("item" to title, "fields" to vaultFields(title)), after = 0.3)
    }
}

private fun vaultFields(title: String): List<Dict> {
    val item = vault.firstOrNull { it.title == title } ?: return emptyList()
    return item.fields.map {
        val path = listOf(item.vault, title, it.section, it.label).filter(String::isNotEmpty)
        mapOf(
            "label" to it.label,
            "section" to it.section,
            "secret" to it.secret,
            "reference" to "op://" + path.joinToString("/")
        )
    }
}

internal fun DemoServer.secretState(value: String, secret: EnvSecret, ask: Boolean): Dict {
    fun state(state: String, message: String = "") = mapOf("state" to state, "message" to message)
    if (value in world.keptSecrets) return state("found")
    if (secret.store == EnvSecret.Store.Keychain) {
        val why = "The keychain on this Mac has no “${secret.place}”."
        return state("missing", if (ask) why else "")
    }
    if (!ask) return state("unknown")
    val there = vault.any { item -> vaultFields(item.title).any { it["reference"] == value } }
    if (!there) return state("missing", "1Password has no “${secret.place}”.")
    world.keptSecrets += value
    return state("found")
}

private fun DemoServer.answer(asked: Dict, found: Dict, after: Double) {
    val reply = mapOf(
        "t" to asked["t"],
        "project" to asked["project"],
        "reqId" to asked["reqId"],
        "ok" to true
    )
    pushAfter(after, reply + found)
}
