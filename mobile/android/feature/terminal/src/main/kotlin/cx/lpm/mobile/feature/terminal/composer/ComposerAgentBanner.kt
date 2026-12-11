package cx.lpm.mobile.feature.terminal.composer

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.OpenAgent
import cx.lpm.mobile.feature.terminal.R

/**
 * Over the message box while an agent's own chat shows: who a message goes to. One at
 * work gets it through Claude; one that's back, or that another agent sent off, can't take
 * one, so it goes to [main], the tab's own agent (iOS `ComposerAgentBanner`).
 */
@Composable
internal fun ComposerAgentBanner(
    agent: OpenAgent,
    main: String,
    forwards: Boolean,
    onBack: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val typography = LpmTheme.typography
    val line = stringResource(
        when {
            forwards -> R.string.composer_agent_working
            agent.working -> R.string.composer_agent_not_forwarded
            else -> R.string.composer_agent_back
        },
        agent.name,
        main
    )
    Row(
        modifier = modifier
            .fillMaxWidth()
            .background(colors.label.copy(alpha = 0.06f), BannerShape)
            .padding(start = 10.dp, end = 4.dp, top = 2.dp, bottom = 2.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_alternate_email),
            contentDescription = null,
            tint = colors.secondaryLabel,
            modifier = Modifier.size(15.dp)
        )
        Text(
            text = buildAnnotatedString {
                append(line)
                val at = line.indexOf(agent.name)
                if (at >= 0) {
                    addStyle(
                        SpanStyle(color = colors.label, fontWeight = FontWeight.Medium),
                        at,
                        at + agent.name.length
                    )
                }
            },
            modifier = Modifier.weight(1f),
            style = typography.footnote,
            color = colors.secondaryLabel,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        val back = stringResource(R.string.conversation_agent_back_main)
        BannerButton(
            enabled = true,
            onClick = onBack,
            modifier = Modifier.semantics { contentDescription = back }
        ) {
            Row(
                Modifier
                    .heightIn(min = 28.dp)
                    .padding(horizontal = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(2.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    painter = painterResource(DesignR.drawable.ic_chevron_left),
                    contentDescription = null,
                    tint = colors.secondaryLabel,
                    modifier = Modifier.size(15.dp)
                )
                Text(
                    stringResource(R.string.conversation_agents_main),
                    style = typography.footnote.copy(fontWeight = FontWeight.Medium),
                    color = colors.secondaryLabel
                )
            }
        }
    }
}
