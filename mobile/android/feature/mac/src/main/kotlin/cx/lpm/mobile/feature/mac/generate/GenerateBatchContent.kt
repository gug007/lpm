package cx.lpm.mobile.feature.mac.generate

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ProminentButton
import cx.lpm.mobile.core.designsystem.component.SecondaryButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.GenerateAnswer
import cx.lpm.mobile.core.model.GenerateBatch
import cx.lpm.mobile.core.ui.media.ConversationMediaActions
import cx.lpm.mobile.feature.mac.R
import cx.lpm.mobile.feature.mac.RequestSheetHeader

/**
 * Everything one agent waits for in one project, answered at once, as the Mac's card shows
 * it: each prompt with its file and its own Edit, and the cost of all (iOS
 * `GenerateBatchSheet`).
 */
@Composable
internal fun GenerateBatchContent(
    batch: GenerateBatch,
    projectLabel: String,
    macName: String,
    waiting: Int,
    busy: Boolean,
    error: String?,
    actions: ConversationMediaActions,
    onAnswer: (List<GenerateAnswer>) -> Unit
) {
    val colors = LpmTheme.colors
    val type = LpmTheme.typography
    val prompts = remember { mutableStateMapOf<String, String>() }
    var editing by remember { mutableStateOf<String?>(null) }
    val size = batch.requests.size
    val first = batch.requests.first()

    Column(
        Modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        RequestSheetHeader(
            icon = if (batch.requests.all { it.isSpeech }) {
                DesignR.drawable.ic_graphic_eq
            } else {
                DesignR.drawable.ic_image
            },
            title = batch.title,
            subtitle = generatePlace(first.project, projectLabel, macName, waiting)
        )

        Column(
            Modifier
                .fillMaxWidth()
                .background(colors.secondarySystemBackground, RoundedCornerShape(12.dp))
        ) {
            batch.requests.forEach { request ->
                key(request.id) {
                    if (request.id != first.id) {
                        HorizontalDivider(Modifier.padding(start = 14.dp), color = colors.separator)
                    }
                    GenerateBatchRow(
                        request = request,
                        facts = batch.own(request),
                        prompt = prompts[request.id] ?: request.prompt,
                        editing = editing == request.id,
                        busy = busy,
                        actions = actions,
                        onPrompt = { prompts[request.id] = it },
                        onEditing = { editing = request.id.takeIf { _ -> it } },
                        onLeaveOut = { onAnswer(listOf(request.answer("deny"))) }
                    )
                }
            }
        }

        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(
                (batch.shared + batch.cost).joinToString(" · "),
                style = type.subheadline,
                color = colors.secondaryLabel
            )
            Text(first.today, style = type.footnote, color = colors.secondaryLabel)
        }

        error?.let { Text(it, style = type.footnote, color = colors.red) }

        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            ProminentButton(
                text = if (batch.allowsProject) {
                    stringResource(R.string.generate_allow_in, projectLabel)
                } else {
                    stringResource(R.string.generate_allow_these, size)
                },
                onClick = {
                    onAnswer(
                        if (batch.allowsProject) {
                            batch.projectAnswers(prompts)
                        } else {
                            batch.answers("once", prompts)
                        }
                    )
                },
                busy = busy,
                enabled = !busy
            )
            if (batch.allowsProject) {
                SecondaryButton(
                    text = stringResource(R.string.generate_just_these, size),
                    onClick = { onAnswer(batch.answers("once", prompts)) },
                    enabled = !busy,
                    modifier = Modifier.fillMaxWidth()
                )
            }
            SecondaryButton(
                text = stringResource(R.string.generate_deny_all),
                onClick = { onAnswer(batch.answers("deny")) },
                enabled = !busy,
                contentColor = colors.red,
                modifier = Modifier.fillMaxWidth()
            )
        }
    }
}
