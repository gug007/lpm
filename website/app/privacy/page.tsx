import type { Metadata } from "next";
import Link from "next/link";
import { ConsentSettingsButton } from "@/components/consent-settings-button";
import { MOBILE_PATH, PRIVACY_PATH, REPO_URL } from "@/lib/links";

const DESCRIPTION =
  "Privacy policy for lpm: what the desktop app, the lpm Link apps for iPhone and Android, and the lpm.cx website collect, how optional push notifications work, and your rights.";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: DESCRIPTION,
  alternates: {
    canonical: PRIVACY_PATH,
  },
  openGraph: {
    title: "Privacy Policy",
    description: DESCRIPTION,
    type: "website",
    url: PRIVACY_PATH,
    siteName: "lpm",
  },
  twitter: {
    card: "summary_large_image",
    title: "Privacy Policy",
    description: DESCRIPTION,
  },
};

export default function PrivacyPage() {
  return (
    <article className="max-w-3xl mx-auto px-6 pt-28 pb-16 sm:pt-32 sm:pb-20">
      <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">
        Privacy Policy
      </h1>
      <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">
        Last updated: January 1, 2027
      </p>

      <section className="mt-10 space-y-4 text-sm leading-relaxed text-gray-700 dark:text-gray-300">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
          Summary
        </h2>
        <p>
          lpm is an open-source project. The <strong>software itself</strong>{" "}
          (the lpm desktop app and the lpm Link apps for iPhone and Android)
          runs on your own machines. It does not collect, transmit, or share
          any personal data. On its own, the desktop app checks GitHub for
          updates, fetches your projects&rsquo; Git remotes for new commits and
          looks up their pull requests and checks, and if you pair a phone it
          sends push notifications. Two more are on
          until you turn them off: the desktop app&rsquo;s crash reports, and
          its daily usage ping, which lets us
          count how many computers use lpm without telling them apart. On Android, two Google
          components the app is built with also talk to Google: one reads the
          pairing QR code, the other delivers notifications. Features you set
          up yourself, such as Gmail, Linear or Telegram automations, a shared
          tab or a cloud voice, reach only the service you chose. All of this
          is described below.
        </p>
        <p>
          This <strong>website</strong> (lpm.cx) uses a small amount of
          third-party analytics to understand traffic. Details below.
        </p>
      </section>

      <section className="mt-8 space-y-4 text-sm leading-relaxed text-gray-700 dark:text-gray-300">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
          The software (desktop app)
        </h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>
            No tracking. Crash reports and the daily usage ping, both described
            below, can be turned off in Settings.
          </li>
          <li>No account required.</li>
          <li>
            All project configuration and state stays on your local machine.
          </li>
          <li>
            <strong>Update checks</strong>: the desktop app asks GitHub&rsquo;s
            releases API for the latest version at launch and every 24 hours.
            Updates, and the lpm build a Linux server installs when you add it
            as a host, download from GitHub Releases.
          </li>
          <li>
            <strong>Skill updates</strong>: for a global skill installed with
            skills.sh or linked in from a git clone, the Skills tab asks its
            source for a newer version at most once an hour: GitHub&rsquo;s API,
            without your account, or the clone&rsquo;s own remote through git.
            What changed reads the skill&rsquo;s newer files the same way, when
            you click it. Update runs npx skills update or git pull for you.
          </li>
          <li>
            <strong>Link icons</strong>: when a project&rsquo;s About holds a
            link, the desktop app asks that link&rsquo;s site for its icon,
            from the site&rsquo;s home page, never the link itself, and keeps
            it on your computer for 30 days. Phones get the icon from your
            computer.
          </li>
          <li>
            <strong>AI features</strong> (commit and pull request text,
            Generate with AI, prompt rewrites) run through the agent CLI you
            installed, under your own account, so that provider receives what
            you send it. lpm hosts no model of its own.
          </li>
          <li>
            <strong>Support chat</strong>: only when you start one. The
            desktop app searches lpm&rsquo;s public issues and pull requests on
            GitHub for up to three words from your report, leaving out paths,
            addresses and your project names, and when one is already fixed,
            reads lpm&rsquo;s public releases to tell whether your version has
            the fix. It then downloads lpm&rsquo;s public source for your
            version, all without your account. Your own agent
            CLI works in that copy under your account, so its provider receives
            your report and anything you attach: a screenshot, a short
            recording of lpm&rsquo;s window, a file, or lines
            of lpm&rsquo;s log or a project&rsquo;s config that you review
            first, with names, paths and credentials taken out. Nothing goes to
            GitHub from the chat until you agree, through your own sign-in.
            Once the agent has pushed a fix, the app asks GitHub, through that
            same sign-in, for the pull request it opened, to link it.
          </li>
          <li>
            <strong>lpm&rsquo;s log</strong>: when started from Finder, the
            Start menu or a desktop launcher, the desktop app writes its
            warnings and errors to ~/.lpm/logs/desktop.log, kept under 2 MB on
            your computer. It goes nowhere unless you attach lines of it to a
            support chat.
          </li>
          <li>
            <strong>Your Git hosts</strong>: your own git and the GitHub or
            GitLab CLI connect under your accounts. Check for new commits,
            under Settings &rsaquo; Git, fetches each project&rsquo;s remote
            at most every 10 minutes until you turn it off. While a project is
            on screen, the desktop app asks GitHub or GitLab for its
            branch&rsquo;s pull request and checks, about once a minute and
            every 20 seconds while checks run, and it follows the checks of each
            push you make until they finish. Automations that start on pull
            requests, CI or issues ask every two minutes while one is on. Once
            per launch, until it finds a star, the app also asks GitHub whether
            you&rsquo;ve starred lpm.
          </li>
          <li>
            <strong>1Password</strong>: only when you pick a 1Password item for
            a project&rsquo;s env or as a site&rsquo;s login, start something
            whose env points at one, or lpm signs an agent in with one. The
            desktop app reads it with 1Password&rsquo;s own command line
            tool, under your account.
          </li>
          <li>
            <strong>Lesson thumbnails</strong>: when the app suggests a video
            lesson, its picture loads from YouTube&rsquo;s image server
            (i.ytimg.com).
          </li>
          <li>
            <strong>Gmail, Linear and Telegram</strong>: only if you set them
            up for automations. An automation that starts on email holds one
            encrypted connection to Gmail&rsquo;s mail server, and while you
            write or test one, the app searches the last 30 days of your mail
            and shows you the sender, subject and date of what would start it,
            on your computer or on a phone or computer paired with it. One that
            starts on Linear issues asks Linear&rsquo;s API every two minutes.
            With a Telegram bot added under Settings &rsaquo; Notifications,
            results go to your chat through Telegram&rsquo;s Bot API, and the
            app asks it for your replies. Each password, key or token stays in
            your computer&rsquo;s secret store, and what is read for a run goes
            only to that run on your computer.
          </li>
          <li>
            <strong>Shared tabs</strong>: only when you share a terminal tab
            with someone&rsquo;s browser. It joins through lpm&rsquo;s relay on
            Cloudflare, encrypted end to end between their browser and your
            computer, so the relay can&rsquo;t read it.
          </li>
          <li>
            <strong>Built-in Tailscale</strong>: only if you sign in to
            Tailscale in lpm. Then it joins your tailnet through
            Tailscale&rsquo;s servers, under your own Tailscale account.
          </li>
          <li>
            <strong>Cloud voices and images</strong>: only with an API key you
            saved in lpm. Text to Speech&rsquo;s OpenAI and Google voices, lpm
            generate and cloud-narrated videos send the text
            or prompt from your computer straight to OpenAI or Google (Gemini
            or Cloud Text-to-Speech), billed to your key, and that provider
            receives it. Kokoro downloads its model once, from PyPI and Hugging Face, and Phonon downloads its own once, from Hugging Face, then each speaks on your computer; they and the local video voice send your text nowhere.
          </li>
          <li>
            <strong>Video answers</strong>: only when you set them up. The
            setup downloads the explaincast skill from GitHub, its recording
            tools (through Homebrew and npm on a Mac; from nodejs.org, GitHub
            and npm on Linux and Windows), Playwright&rsquo;s Chromium, with
            the system libraries it needs from your Linux distribution, and a
            voice model from Hugging Face. After that, the app asks
            GitHub&rsquo;s API at launch and every 24 hours, without your
            account, whether the skill has a newer version, and replaces the
            copy it downloaded, unless you changed it.
          </li>
          <li>
            <strong>Crash reports</strong> are on until you turn off Send
            crash reports in Settings, under General, and each computer has
            its own switch. While it is on, an error lpm didn&rsquo;t expect is
            sent to Sentry (sentry.io), the service where we read the reports.
            A report holds the error and where in lpm it happened, your lpm
            version, operating system version and processor type, and the
            app&rsquo;s own recent events. Your code, terminal output, prompts
            and project settings are never part of it. The error text can name
            the project it was about, but a file path under your home folder,
            a drive letter or a mounted disk is cut to where it starts, like
            ~/.lpm/&hellip;, so your home folder name and the folders and files
            you keep there aren&rsquo;t in it. Anything that looks
            like a password or token is removed too, before it leaves your
            computer. A report has no account or name on
            it, and Sentry is set to keep neither the address it came from nor
            a location worked out from it. Turning the switch off stops reports
            at once. With it off, the screen lpm shows after a crash still has
            a Send report button, which sends that one error when you press it.
          </li>
          <li>
            <strong>Daily usage ping</strong>: on each day you use the desktop
            app, it sends one ping, so we can count how many computers use lpm
            each day, week and month. It is on until you turn off Send daily
            usage ping in Settings, under General, and each computer has its
            own switch. A Linux server you add as a host sends one on each day
            it runs, and has its own switch too. A ping says that lpm was used
            that day and whether it is the first day this week or this month,
            your lpm version, operating system and processor type, whether the
            computer is one you sit at or a server, the month lpm was installed
            and whether that was in the last few days, and how many days ago it
            was installed, in groups: the same day, the next day, 2 to 6, 7 to
            13, 14 to 29, or 30 or more. The first ping of a week also says how
            many calendar weeks ago that was: 0, 1, 2, 3, 4 to 7, or 8 or more.
            On a computer that installed lpm from December 2026 on, a ping also
            says which of six first steps lpm has seen: opening Add project or
            trying to add one another way, adding a project, starting a
            service, typing in a terminal, running an AI agent in lpm, and
            pairing a phone. The first time
            such a computer takes one of those steps, it sends that step once,
            with the lpm version, operating system and install age group, so
            people who try lpm only once are counted too. It has no ID,
            account or name on it, so one day&rsquo;s ping can&rsquo;t be
            matched with another&rsquo;s, and your code, projects, terminal
            output and prompts are never part of it. Pings go to a server we
            run on Cloudflare, which adds each one to that day&rsquo;s totals
            and keeps nothing else: not the ping itself, and not the address it
            came from, which is used only to stop one address from sending more
            than a few pings a minute.
          </li>
          <li>
            <strong>Uninstalling on Windows</strong>: after it removes lpm, the
            uninstaller opens lpm.cx/uninstalled in your browser, which asks
            why you left. Nothing is sent unless you pick a reason and press
            Send. Then the reason, anything you typed, and the lpm version and
            operating system from the page&rsquo;s link go to the same
            Cloudflare server, which counts the reasons per day and keeps what
            you typed, with nothing that says who sent it: not your name and
            not your address.
          </li>
          <li>
            <strong>Push notifications</strong> are sent only if you pair a{" "}
            <Link
              href={MOBILE_PATH}
              className="underline hover:text-gray-900 dark:hover:text-gray-100"
            >
              phone
            </Link>
            . Apple and Google require a signing key to deliver them, so those
            notifications are relayed through a server we run, which hands them
            to Apple Push Notification service or Firebase Cloud Messaging. The
            contents are sealed on your computer (or the Linux server your phone
            is paired with) and can only be opened by your phone — we, Apple and
            Google can see that a notification was relayed and to which device,
            never what it says. When your computer starts your iPhone&rsquo;s
            Lock Screen card, the start also carries the computer&rsquo;s random
            id and the words &ldquo;Agents at work&rdquo;; the card&rsquo;s
            contents stay sealed.
            Terminal output, keystrokes, diffs, and files go straight from your
            computer to your phone. If you wear an Apple Watch, your iPhone
            shows the opened alert there like any other notification.
            lpm Link&rsquo;s Watch app gets its list and sends your answers
            through lpm Link on your iPhone, and keeps the last list on the
            Watch for its complication.
          </li>
          <li>
            Source code is available at{" "}
            <a
              href={REPO_URL}
              className="underline hover:text-gray-900 dark:hover:text-gray-100"
            >
              github.com/gug007/lpm
            </a>{" "}
            so you can verify this for yourself.
          </li>
        </ul>
      </section>

      <section className="mt-8 space-y-4 text-sm leading-relaxed text-gray-700 dark:text-gray-300">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
          The iOS app (lpm Link)
        </h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>No analytics, tracking, or telemetry. No data is collected.</li>
          <li>
            The app talks only to the machines you pair it with, meaning a
            computer or a Linux server running lpm, over whatever route reaches them
            (your home network, Tailscale, or an address you enter). Nothing is
            sent to any server we control.
          </li>
          <li>
            Dictation recognizes your words on the phone. If the phone
            hasn&rsquo;t downloaded speech recognition for your language, iOS
            sends the audio to Apple&rsquo;s servers instead, under Apple&rsquo;s
            privacy policy.
          </li>
          <li>
            Camera access is used to scan the pairing QR code and, when you tap
            Take Photo, to attach a photo to a prompt or a project note. Photos
            go only to the computer or server you paired with.
          </li>
          <li>
            <strong>Built-in Tailscale</strong> is off unless you turn it on.
            Then the phone joins your tailnet through Tailscale&rsquo;s servers
            and you sign in with your own Tailscale account, under{" "}
            <a
              href="https://tailscale.com/privacy-policy"
              className="underline hover:text-gray-900 dark:hover:text-gray-100"
              rel="noopener noreferrer"
              target="_blank"
            >
              Tailscale&rsquo;s privacy policy
            </a>
            . lpm turns off Tailscale&rsquo;s own logging, so its logs stay on
            the phone.
          </li>
          <li>
            So you can read an agent&rsquo;s tab while your computer is asleep
            or out of reach, the app keeps each tab&rsquo;s last screen and last
            answer on the phone. They are left out of backups, and deleted when
            you remove that computer from the app.
          </li>
          <li>
            The pairing credential is stored in the iOS Keychain on your device.
          </li>
          <li>No account is required.</li>
        </ul>
      </section>

      <section className="mt-8 space-y-4 text-sm leading-relaxed text-gray-700 dark:text-gray-300">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
          The Android app (lpm Link)
        </h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>
            No analytics, tracking, or telemetry of our own. The app talks only
            to the machines you pair it with, over whatever route reaches them
            (your home network, Tailscale, or an address you enter). Nothing is
            sent to any server we control.
          </li>
          <li>
            <strong>Local network</strong>: on Android 17 and later the app asks
            for &ldquo;nearby devices&rdquo; access. It uses it only to find and
            reach your computers on the same Wi-Fi.
          </li>
          <li>
            <strong>Camera</strong> access is used to scan the pairing QR code
            and, when you tap Take Photo, to attach a photo to a prompt or a
            project note. Photos go only to the computer or server you paired
            with. The QR code is read on the phone by Google&rsquo;s ML Kit,
            which sends Google diagnostic data about its own use (device model
            and Android version, app version, a per-install identifier, and
            performance figures such as how long a scan took) — never the
            camera image or what the code says.
          </li>
          <li>
            <strong>Notifications</strong>: once you allow notifications, the
            app registers with Google&rsquo;s Firebase Cloud Messaging, which
            gives this install an identifier. The app sends that identifier to
            the computers you paired with so they can address notifications to
            it, as described above. Until you allow notifications, the app
            doesn&rsquo;t contact Firebase at all.
          </li>
          <li>
            <strong>Built-in Tailscale</strong> is off unless you turn it on.
            Then the phone joins your tailnet through Tailscale&rsquo;s servers
            and you sign in with your own Tailscale account, under{" "}
            <a
              href="https://tailscale.com/privacy-policy"
              className="underline hover:text-gray-900 dark:hover:text-gray-100"
              rel="noopener noreferrer"
              target="_blank"
            >
              Tailscale&rsquo;s privacy policy
            </a>
            . lpm turns off Tailscale&rsquo;s own logging, so its logs stay on
            the phone.
          </li>
          <li>
            So you can read an agent&rsquo;s tab while your computer is asleep
            or out of reach, the app keeps each tab&rsquo;s last screen and last
            answer on the phone. They are left out of backups, and deleted when
            you remove that computer from the app.
          </li>
          <li>
            The pairing credential is encrypted with a key in the Android
            Keystore, which never leaves your phone, and the app&rsquo;s data
            is excluded from cloud backups.
          </li>
          <li>No account is required.</li>
        </ul>
      </section>

      <section className="mt-8 space-y-4 text-sm leading-relaxed text-gray-700 dark:text-gray-300">
        <h2
          id="website-analytics"
          className="scroll-mt-24 text-lg font-semibold text-gray-900 dark:text-gray-100"
        >
          Website analytics
        </h2>
        <p>
          lpm.cx uses the following third-party services to understand website
          traffic and measure ad performance:
        </p>
        <ul className="list-disc pl-5 space-y-1">
          <li>
            <strong>Google Analytics</strong> — aggregated visitor statistics
            (pages visited, referrer, approximate location, device type).
          </li>
          <li>
            <strong>Google Ads</strong> — conversion measurement for ads that
            link to the site.
          </li>
        </ul>
        <p>
          These services may set cookies in your browser. Visitors from the
          European Economic Area, the United Kingdom and Switzerland are asked
          first. Until they allow it, Google&rsquo;s tags store no cookies and
          only tell Google, without cookies, that a page was visited. lpm.cx
          keeps the answer in your browser, with a cookie that records whether
          to ask. <ConsentSettingsButton />.
        </p>
        <p>
          You can also opt out by using browser settings, an ad blocker, or
          the{" "}
          <a
            href="https://tools.google.com/dlpage/gaoptout"
            className="underline hover:text-gray-900 dark:hover:text-gray-100"
            rel="noopener noreferrer"
            target="_blank"
          >
            Google Analytics opt-out add-on
          </a>
          .
        </p>
        <p>
          Lesson videos load YouTube&rsquo;s player, from
          youtube-nocookie.com, only when you press play.
        </p>
      </section>

      <section className="mt-8 space-y-4 text-sm leading-relaxed text-gray-700 dark:text-gray-300">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
          What we don&rsquo;t do
        </h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>We don&rsquo;t sell your data.</li>
          <li>We don&rsquo;t bundle third-party software with the installer.</li>
          <li>We don&rsquo;t run ads inside the software.</li>
          <li>We don&rsquo;t require an account to use lpm.</li>
        </ul>
      </section>

      <section className="mt-8 space-y-4 text-sm leading-relaxed text-gray-700 dark:text-gray-300">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
          Your rights
        </h2>
        <p>
          Because the software stores no personal data on our side, there is
          nothing for us to export, correct, or delete. Crash reports carry no
          name or account, so we can&rsquo;t tell which ones
          came from you, daily usage pings are kept only as totals, and an
          answer on the uninstall page carries no name or address. For website analytics
          data handled by Google, see Google&rsquo;s privacy policy and
          opt-out tools linked above.
        </p>
      </section>

      <section className="mt-8 space-y-4 text-sm leading-relaxed text-gray-700 dark:text-gray-300">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
          Changes
        </h2>
        <p>
          If this policy changes, the &ldquo;last updated&rdquo; date at the
          top of the page will change with it.
        </p>
      </section>

      <section className="mt-8 space-y-4 text-sm leading-relaxed text-gray-700 dark:text-gray-300">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
          Contact
        </h2>
        <p>
          Questions? Open an issue at{" "}
          <a
            href={`${REPO_URL}/issues`}
            className="underline hover:text-gray-900 dark:hover:text-gray-100"
          >
            github.com/gug007/lpm/issues
          </a>
          .
        </p>
      </section>

      <div className="mt-12 text-xs text-gray-500 dark:text-gray-400">
        <Link href="/" className="underline hover:text-gray-700 dark:hover:text-gray-300">
          ← Back to home
        </Link>
      </div>
    </article>
  );
}
