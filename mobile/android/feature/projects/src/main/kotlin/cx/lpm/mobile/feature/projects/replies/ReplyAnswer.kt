package cx.lpm.mobile.feature.projects.replies

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.component.MarkdownText
import cx.lpm.mobile.core.designsystem.component.MessageReading
import cx.lpm.mobile.core.designsystem.component.ReadingPill
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentReply
import cx.lpm.mobile.feature.projects.R

/**
 * The answer as Markdown under Listen, which becomes the "Reading" pill while it's read
 * aloud, the part being read marked as it goes. Its own composable, as the only part of
 * the reply that changes with each word spoken.
 */
@Composable
internal fun ReplyAnswer(
    reply: AgentReply,
    text: String,
    reading: (@Composable (AgentReply, String) -> MessageReading)?,
    modifier: Modifier = Modifier
) {
    val heard = reading?.invoke(reply, text)
    val mode = heard?.mode
    Column(modifier.fillMaxWidth()) {
        when {
            mode != null -> ReadingPill(mode, heard.toggle, Modifier.padding(top = 14.dp))

            heard != null -> CapsuleButton(
                text = stringResource(R.string.reply_listen),
                onClick = heard.toggle,
                modifier = Modifier
                    .padding(top = 14.dp)
                    .heightIn(min = 34.dp),
                textStyle = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
                leading = {
                    Icon(
                        painter = painterResource(DesignR.drawable.ic_volume_up_fill),
                        contentDescription = null,
                        tint = LpmTheme.colors.tint,
                        modifier = Modifier.size(18.dp)
                    )
                }
            )
        }
        MarkdownText(
            text = text,
            spoken = heard?.mark,
            onSpokenTap = heard?.onSpokenTap,
            followSpoken = heard?.follow,
            labels = true,
            modifier = Modifier.padding(top = 16.dp)
        )
    }
}
