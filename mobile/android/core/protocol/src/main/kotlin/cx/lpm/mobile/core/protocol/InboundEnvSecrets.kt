package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.EnvSecretState
import cx.lpm.mobile.core.model.EnvSecretStores
import cx.lpm.mobile.core.model.OnePasswordField
import cx.lpm.mobile.core.model.OnePasswordItem
import cx.lpm.mobile.core.model.obj
import cx.lpm.mobile.core.model.objects
import kotlinx.serialization.json.JsonObject

/** The answer to any request about a service's secrets, paired with it by [reqId]. */
data class EnvSecretReply(
    val reqId: String,
    val error: String?,
    val stores: EnvSecretStores = EnvSecretStores(),
    val states: Map<String, EnvSecretState> = emptyMap(),
    val items: List<OnePasswordItem> = emptyList(),
    val fields: List<OnePasswordField> = emptyList()
) : Inbound

internal val envSecretParsers = parsers {
    for (type in listOf("envSecrets", "envSecretSave", "onePasswordItems", "onePasswordFields")) {
        put(type) { o ->
            EnvSecretReply(
                reqId = o.str("reqId"),
                error = o.failure("The Mac couldn't do that."),
                stores = o.obj("stores")?.let(EnvSecretStores::parse) ?: EnvSecretStores(),
                states = o.obj("states").orEmpty().mapNotNull { (reference, state) ->
                    (state as? JsonObject)?.let { reference to EnvSecretState.parse(it) }
                }.toMap(),
                items = o.objects("items").orEmpty().mapNotNull(OnePasswordItem::parse),
                fields = o.objects("fields").orEmpty().mapNotNull(OnePasswordField::parse)
            )
        }
    }
}
