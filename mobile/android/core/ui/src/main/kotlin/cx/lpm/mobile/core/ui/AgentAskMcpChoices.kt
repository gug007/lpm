package cx.lpm.mobile.core.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.model.McpFormAction
import cx.lpm.mobile.core.model.McpFormField

/**
 * The choices of the list open on the highlighted field. The terminal shows as many as
 * fit, so a longer list turns a page at a time. The desktop's ConversationAskMcpChoices.
 */
@Composable
internal fun AgentAskMcpChoices(
    field: McpFormField,
    enabled: Boolean,
    onAct: (McpFormAction) -> Unit
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (field.choicesAbove > 0) {
            McpFormMore(
                pluralStringResource(
                    R.plurals.ui_mcp_form_more_above,
                    field.choicesAbove,
                    field.choicesAbove
                ),
                enabled
            ) { onAct(McpFormAction.More(-1)) }
        }
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            field.choices.orEmpty().forEachIndexed { at, choice ->
                val icon = when {
                    field.many && choice.picked -> DesignR.drawable.ic_check_box_fill
                    field.many -> DesignR.drawable.ic_check_box_outline_blank
                    choice.picked -> DesignR.drawable.ic_circle_circle
                    else -> DesignR.drawable.ic_circle
                }
                McpFormButton(
                    choice.label,
                    enabled,
                    if (choice.picked) McpFormLook.Amber else McpFormLook.Plain,
                    icon,
                    picked = choice.picked
                ) { onAct(McpFormAction.Choose(at)) }
            }
            if (field.many) {
                McpFormButton(
                    stringResource(R.string.ui_mcp_form_done),
                    enabled,
                    McpFormLook.Quiet
                ) { onAct(McpFormAction.Close) }
            }
        }
        if (field.choicesBelow > 0) {
            McpFormMore(
                pluralStringResource(
                    R.plurals.ui_mcp_form_more_below,
                    field.choicesBelow,
                    field.choicesBelow
                ),
                enabled
            ) { onAct(McpFormAction.More(1)) }
        }
    }
}
