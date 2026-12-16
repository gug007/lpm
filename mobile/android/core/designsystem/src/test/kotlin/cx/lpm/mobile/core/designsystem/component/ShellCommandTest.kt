package cx.lpm.mobile.core.designsystem.component

import org.junit.Assert.assertEquals
import org.junit.Test

/** The desktop's plainCommands.test.ts, and iOS `CodeBlockRunTests`. */
class ShellCommandTest {
    @Test
    fun plainTextThatReadsAsCommandsIsTold() {
        val commands = listOf(
            "pnpm db:apply packages/db/drizzle/0193_new_words.sql",
            "cd web && pnpm install\npnpm dev",
            "npm run dev   # starts the dev server",
            "# install the tools\nbrew install jq\n\nmake build",
            "git commit -m \"Fix the login, and add a test.\"",
            "NODE_ENV=production sudo node server.js",
            "docker run \\\n  -p 80:80 \\\n  nginx",
            "docker build .",
            "cd ..",
            "./gradlew check",
            "./scripts/deploy.sh",
            "\$ anything goes\nits output"
        )
        for (code in commands) assertEquals(code, true, PlainCommands.reads(code))
        val others = listOf(
            "",
            "Thanks for the report.",
            "make sure the server is running",
            "go to Settings",
            "docker is not installed",
            "git push failed.",
            "npm ERR! code ELIFECYCLE",
            "npm warn deprecated glob@7",
            "node\npnpm\ndocker",
            "node 20\npnpm 9.1.0",
            "git     version control",
            "pnpm test\n12 passed",
            "./src/auth.ts\n./src/session.ts",
            "# only a note",
            "\$ 50 a month",
            "GET /api/users 200",
            List(13) { "npm test" }.joinToString("\n")
        )
        for (code in others) assertEquals(code, false, PlainCommands.reads(code))
    }

    @Test
    fun aCommandLeftWithoutALanguageRunsUnlessItIsAFiles() {
        assertEquals("npm test", ShellCommand.offered("npm test", "", null))
        assertEquals("npm test", ShellCommand.offered("\$ npm test\n> 12 passed", "Text", null))
        assertEquals("", ShellCommand.offered("Thanks!", "", null))
        assertEquals("", ShellCommand.offered("npm test", "ts", null))
        val file = CodeFile("notes.txt", 0, 0)
        assertEquals("", ShellCommand.offered("npm test", "text", file))
    }
}
