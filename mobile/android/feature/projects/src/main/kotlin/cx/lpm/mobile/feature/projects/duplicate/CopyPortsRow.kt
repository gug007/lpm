package cx.lpm.mobile.feature.projects.duplicate

import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.LpmSwitch
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.COPY_PORT_STEP
import cx.lpm.mobile.core.model.PortedService
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.copyPortLines
import cx.lpm.mobile.core.model.nextCopySlots
import cx.lpm.mobile.core.model.originalIn
import cx.lpm.mobile.core.model.portedServices
import cx.lpm.mobile.feature.projects.R

/**
 * In Duplicate's Options: every copy of the project on ports of its own, so they can
 * all run at once, with where each service's port lands in the copies about to be
 * made (iOS `CopyPortsRow`). The choice is the original's and saves the moment it's
 * flipped. Nothing for an SSH project or one with no service on a port.
 */
@Composable
fun CopyPortsRow(
    project: Project,
    projects: List<Project>,
    count: Int,
    onChange: (Boolean) -> Unit,
    modifier: Modifier = Modifier
) {
    val current = projects.firstOrNull { it.name == project.name } ?: project
    val original = current.originalIn(projects)
    val services = original.portedServices()
    if (current.isRemote || services.isEmpty()) return
    val on = current.copyPorts != null
    val step = current.copyPorts ?: COPY_PORT_STEP
    val title = stringResource(R.string.copy_ports_title)
    val detail = if (on) {
        stringResource(R.string.copy_ports_on, step.toString(), original.label)
    } else {
        stringResource(R.string.copy_ports_off, original.label)
    }
    ListRow(
        modifier = modifier,
        trailing = {
            LpmSwitch(
                checked = on,
                onCheckedChange = onChange,
                modifier = Modifier.offset(x = 2.dp),
                contentDescription = title
            )
        }
    ) {
        Column(
            modifier = Modifier
                .weight(1f)
                .clickable(
                    interactionSource = remember { MutableInteractionSource() },
                    indication = null,
                    role = Role.Switch,
                    onClick = { onChange(!on) }
                ),
            verticalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            Text(title, style = LpmTheme.typography.body)
            Text(
                detail,
                style = LpmTheme.typography.footnote,
                color = LpmTheme.colors.secondaryLabel
            )
        }
        Spacer(Modifier.width(8.dp))
    }
    if (on) {
        val slots = nextCopySlots(
            copies = projects.filter { it.parentName == original.name },
            step = step,
            count = count.coerceAtLeast(1)
        )
        PortPlan(services, copyPortLines(services, slots, step))
    }
}

@Composable
private fun PortPlan(services: List<PortedService>, lines: List<String>) {
    val colors = LpmTheme.colors
    val mono = LpmTheme.typography.footnote.copy(fontFamily = FontFamily.Monospace)
    val env = stringResource(R.string.copy_ports_env)
    ListRow {
        Column(
            Modifier
                .weight(1f)
                .padding(vertical = 2.dp),
            verticalArrangement = Arrangement.spacedBy(3.dp)
        ) {
            services.forEachIndexed { i, service ->
                val fixed = stringResource(R.string.copy_ports_fixed, service.port.toString())
                Text(
                    buildAnnotatedString {
                        append(lines[i])
                        if (service.fixed) {
                            val note = SpanStyle(colors.orange, fontFamily = FontFamily.Default)
                            withStyle(note) { append("  $fixed") }
                        }
                    },
                    style = mono,
                    color = colors.secondaryLabel,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
            Text(
                monoVariables(env, listOf("\$PORT", "\$LPM_PORT_<SERVICE>")),
                style = LpmTheme.typography.footnote,
                color = colors.secondaryLabel,
                modifier = Modifier.padding(top = 2.dp)
            )
        }
    }
}

/** [text] with each of [names] set in a monospaced font. */
private fun monoVariables(text: String, names: List<String>): AnnotatedString =
    buildAnnotatedString {
        append(text)
        for (name in names) {
            val at = text.indexOf(name)
            if (at < 0) continue
            addStyle(SpanStyle(fontFamily = FontFamily.Monospace), at, at + name.length)
        }
    }
