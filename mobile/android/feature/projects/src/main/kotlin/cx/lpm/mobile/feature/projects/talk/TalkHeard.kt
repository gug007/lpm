package cx.lpm.mobile.feature.projects.talk

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.talk.TalkState
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.trimmingWhitespace
import cx.lpm.mobile.feature.projects.R

/**
 * The sentence the plan or answer came from, as it was heard or typed, and the changes
 * said to the plan since; for a change that couldn't be made, only what was said as the
 * change (iOS `TalkHeard`). Change keeps the plan and asks what to change.
 */
@Composable
internal fun TalkHeard(talk: TalkState, onChange: (() -> Unit)? = null) {
    val colors = LpmTheme.colors
    val type = LpmTheme.typography
    Row(
        Modifier
            .fillMaxWidth()
            .background(colors.secondarySystemBackground, RoundedCornerShape(12.dp))
            .padding(horizontal = 12.dp, vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(
                if (talk.changing) {
                    stringResource(R.string.talk_change_line, talk.text.trimmingWhitespace())
                } else {
                    stringResource(R.string.talk_heard, talk.sentence)
                },
                style = type.callout,
                color = colors.label
            )
            talk.changes.takeUnless { talk.changing }.orEmpty().forEach { change ->
                Text(
                    stringResource(R.string.talk_changed_line, change),
                    style = type.footnote,
                    color = colors.secondaryLabel
                )
            }
        }
        onChange?.let { ChangeButton(it) }
    }
}

/** "Change", with the wand: say what to change in the plan. */
@Composable
private fun ChangeButton(onClick: () -> Unit) {
    val colors = LpmTheme.colors
    val label = stringResource(R.string.talk_say_change)
    Row(
        Modifier
            .defaultMinSize(minHeight = 28.dp)
            .clickableNoIndication(onClick = onClick)
            .clearAndSetSemantics {
                contentDescription = label
                role = Role.Button
                onClick {
                    onClick()
                    true
                }
            },
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_auto_fix_high),
            contentDescription = null,
            tint = colors.tint,
            modifier = Modifier.size(16.dp)
        )
        Text(
            stringResource(R.string.talk_change),
            style = LpmTheme.typography.subheadline,
            color = colors.tint
        )
    }
}
