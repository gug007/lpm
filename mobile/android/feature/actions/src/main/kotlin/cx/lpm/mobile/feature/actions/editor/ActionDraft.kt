package cx.lpm.mobile.feature.actions.editor

import cx.lpm.mobile.core.model.ActionInputDraft
import cx.lpm.mobile.core.model.ActionInputsYaml
import cx.lpm.mobile.core.model.Zone
import cx.lpm.mobile.core.model.bool
import cx.lpm.mobile.core.model.obj
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.core.model.trimmingWhitespace
import java.util.UUID
import kotlinx.serialization.json.JsonObject

/** A single command button, or a menu of sub-actions. */
enum class ActionKind { Command, Menu }

/** Where an action runs: the YAML `type`, which a plain pop-up run omits. */
enum class ActionRunIn(val typeValue: String?) {
    Popup(null),
    Terminal("terminal"),
    Command("command"),
    Background("background");

    companion object {
        fun from(type: String?): ActionRunIn = entries.firstOrNull { it.typeValue == type } ?: Popup
    }
}

data class ChildDraft(
    /**
     * The item's YAML key on disk, kept so `primary` and saved choices still point at
     * it after its label changes. Empty for a new item.
     */
    val key: String = "",
    val label: String = "",
    val cmd: String = "",
    val runIn: ActionRunIn = ActionRunIn.Terminal,
    /** It opens a page or a menu of its own, which only the configuration file can say. */
    val fileOnly: Boolean = false,
    val id: String = UUID.randomUUID().toString()
) {
    val hasCommand: Boolean get() = cmd.trimmingWhitespace().isNotEmpty()

    /** Named, with nothing to run. An untouched item is none at all. */
    val lacksCommand: Boolean get() = !hasCommand && label.trimmingWhitespace().isNotEmpty()
}

/**
 * What tapping a menu action's button does: open the menu, or run one item (the last
 * one used, or a chosen one) with the rest behind a chevron.
 */
sealed interface PrimaryChoice {
    data object Menu : PrimaryChoice

    data object LastUsed : PrimaryChoice

    data class Child(val id: String) : PrimaryChoice
}

/** Why an action can't be saved yet; the form only greys Save out. */
enum class ActionDraftError { NoName, Colon, NameTaken, NoCommand, Inputs, NoMenuItem, ItemCommand }

/** The action form's draft (iOS `ActionDraft`). */
data class ActionDraft(
    val name: String = "",
    val label: String = "",
    val emoji: String = "",
    val kind: ActionKind = ActionKind.Command,
    val cmd: String = "",
    val cwd: String = "",
    val runIn: ActionRunIn = ActionRunIn.Terminal,
    val reuse: Boolean = false,
    val confirm: Boolean = false,
    val placement: ActionPlacement = ActionPlacement.Header,
    /**
     * Where the action sat on disk. An edit that keeps it there leaves `display` and
     * `layer` as written; a move writes both, the top bar as an explicit `header`,
     * since it overrides a footer or zone display from another file.
     */
    val seededPlacement: ActionPlacement = ActionPlacement.Header,
    val inputs: List<ActionInputDraft> = emptyList(),
    val children: List<ChildDraft> = emptyList(),
    val color: String = "",
    val primary: PrimaryChoice = PrimaryChoice.Menu
) {
    fun validationError(otherKeys: List<String>): ActionDraftError? {
        val key = name.trimmingWhitespace()
        return when {
            key.isEmpty() -> ActionDraftError.NoName

            ':' in key -> ActionDraftError.Colon

            key in otherKeys -> ActionDraftError.NameTaken

            kind == ActionKind.Command && cmd.trimmingWhitespace().isEmpty() ->
                ActionDraftError.NoCommand

            kind == ActionKind.Command && ActionInputsYaml.problem(inputs) != null ->
                ActionDraftError.Inputs

            kind == ActionKind.Menu && children.none {
                it.hasCommand
            } -> ActionDraftError.NoMenuItem

            // A save would drop it.
            kind == ActionKind.Menu && children.any { it.lacksCommand } ->
                ActionDraftError.ItemCommand

            else -> null
        }
    }

    companion object {
        /** A draft seeded from the Mac's mapping for the action called [key]. */
        fun from(body: JsonObject, key: String, zones: List<Zone>): ActionDraft {
            val placement = ActionPlacement.of(
                body.string("display").orEmpty(),
                body.string("layer"),
                zones
            )
            val children = body.obj("actions")?.takeIf { it.isNotEmpty() }?.let(::children)
            val draft = ActionDraft(
                name = key,
                label = body.string("label").orEmpty(),
                emoji = body.string("emoji").orEmpty(),
                kind = if (children != null) ActionKind.Menu else ActionKind.Command,
                cmd = body.string("cmd").orEmpty(),
                cwd = body.string("cwd").orEmpty(),
                runIn = ActionRunIn.from(body.string("type")),
                reuse = body.bool("reuse") == true,
                confirm = body.bool("confirm") == true,
                placement = placement,
                seededPlacement = placement,
                inputs = ActionInputsYaml.drafts(body["inputs"]),
                children = children.orEmpty(),
                color = body.string("color").orEmpty()
            )
            val primary = body.string("primary").orEmpty()
            val child = draft.children.firstOrNull { it.key == primary }
            return draft.copy(
                primary = when {
                    primary == LAST_USED -> PrimaryChoice.LastUsed
                    child != null -> PrimaryChoice.Child(child.id)
                    else -> PrimaryChoice.Menu
                }
            )
        }

        const val LAST_USED = "last-used"

        private fun children(map: JsonObject): List<ChildDraft> = map.mapNotNull { (name, value) ->
            val v = value as? JsonObject ?: return@mapNotNull null
            ChildDraft(
                key = name,
                label = v.string("label") ?: name,
                cmd = v.string("cmd").orEmpty(),
                runIn = ActionRunIn.from(v.string("type")),
                fileOnly = v.string("cmd").isNullOrEmpty()
            )
        }.sortedWith(compareBy(String.CASE_INSENSITIVE_ORDER) { it.label })
    }
}
