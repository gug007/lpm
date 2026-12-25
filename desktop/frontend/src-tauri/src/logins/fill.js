(action, kind) => {
  const shown = (el) => {
    if (!el || el.disabled || el.readOnly) return false;
    const box = el.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) return false;
    const style = getComputedStyle(el);
    return style.visibility !== "hidden" && style.display !== "none" && style.opacity !== "0";
  };
  const words = (el) =>
    [el.name, el.id, el.getAttribute("aria-label"), el.placeholder, el.getAttribute("data-testid")].join(" ");
  const auto = (el) => (el.getAttribute("autocomplete") || "").toLowerCase();
  const textual = (el) => ["text", "email", "tel", "number", ""].includes(el.type);
  const isCode = (el) =>
    textual(el) &&
    (auto(el).includes("one-time-code") ||
      /\b(otp|totp|2fa|mfa|one.?time|verification.?code|auth.?code|security.?code|passcode|code)\b/i.test(words(el)));

  if (action === "probe") {
    for (const el of document.querySelectorAll("[data-lpm-fill]")) el.removeAttribute("data-lpm-fill");
    const inputs = [...document.querySelectorAll("input")].filter(shown);
    const pass = inputs.find((el) => el.type === "password" && !auto(el).includes("new-password"));
    const form = pass && pass.form;
    const candidates = inputs.filter((el) => textual(el) && !isCode(el) && (!form || el.form === form));
    const named = (el) =>
      /username|email/.test(auto(el)) ||
      el.type === "email" ||
      /user|email|e-mail|login|account|identifier/i.test(words(el));
    const signsIn = (el) => {
      if (/username|webauthn/.test(auto(el))) return true;
      if (/login|log-in|signin|sign-in|sign_in|\/auth|\/sso|\/session/i.test(location.pathname)) return true;
      if (!el.form) return false;
      const buttons = [...el.form.querySelectorAll('button, input[type="submit"]')].map((b) => b.textContent || b.value || "");
      const said = [el.form.getAttribute("action"), el.form.id, ...buttons].join(" ");
      return (
        !/subscri|newsletter|feedback|contact|search|track|comment|waitlist/i.test(said) &&
        /next|continue|sign.?in|log.?in|session/i.test(said)
      );
    };
    let user = candidates.find(named);
    if (!user && pass)
      user = candidates.filter((el) => el.compareDocumentPosition(pass) & Node.DOCUMENT_POSITION_FOLLOWING).pop();
    if (user && !pass && !signsIn(user)) user = null;
    const code = pass ? null : inputs.find(isCode);
    const refuses =
      /\b(invalid|incorrect|wrong|expired)\b[^.\n]{0,30}\b(code|passcode|otp|pin)\b|\b(code|passcode|otp|pin)\b[^.\n]{0,30}\b(invalid|incorrect|wrong|expired|(not|didn.t|doesn.t|isn.t|wasn.t)\b[^.\n]{0,12}\b(valid|correct|right|match|recogni[sz]ed|accepted|work))\b|\b(two.factor|2fa|verification|authentication)( authentication)? failed\b/i;
    if (user) user.setAttribute("data-lpm-fill", "user");
    if (pass) pass.setAttribute("data-lpm-fill", "pass");
    if (code) code.setAttribute("data-lpm-fill", "code");
    const captcha = !!document.querySelector(
      'iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="turnstile"], .g-recaptcha, .h-captcha, .cf-turnstile',
    );
    const shownText = ((document.body && document.body.innerText) || "").slice(0, 4000);
    const waits =
      /check your (phone|device)|approve (the |this |your )?(sign.?in|log.?in|request)|sent (you )?an? (sign.?in )?(request|notification|push|prompt)|push (notification )?sent|duo push|tap (yes|approve)|enter the number shown|waiting for (your )?(approval|confirmation)|(insert|touch|use) your (security key|passkey)/i.test(
        shownText,
      );
    const blocked = /this browser or app may not be secure/i.test(shownText);
    return {
      host: location.host,
      href: location.href,
      doc: performance.timeOrigin,
      ready: document.readyState,
      user: !!user,
      filled: user ? user.value : "",
      pass: !!pass,
      code: !!code,
      coded: !!(code && code.value),
      wrong: !!code && (code.getAttribute("aria-invalid") === "true" || refuses.test(shownText)),
      captcha,
      waits,
      blocked,
    };
  }

  // "provider:{names,bare}" is the button that signs in with a provider,
  // "account:<username>" that account in a provider's list of them, "other:"
  // its "Use another account", and "door:" a page's "Log in" link or button.
  // "find" says whether it's there; "spot" marks it and says where to press
  // it, or for a door that's a link, where it goes.
  if (action === "find" || action === "spot") {
    const at = kind.indexOf(":");
    const what = kind.slice(0, at);
    const arg = kind.slice(at + 1);
    const label = (el) =>
      [el.textContent, el.value, el.getAttribute("aria-label"), el.title, ...[...el.querySelectorAll("img[alt]")].map((i) => i.alt)]
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
    const pressable = [
      ...document.querySelectorAll('a, button, [role="button"], [role="link"], input[type="submit"], input[type="button"], [data-identifier]'),
    ].filter(shown);
    let pick = null;
    if (what === "provider") {
      const { names, bare } = JSON.parse(arg);
      const said = new RegExp(`\\b(with|using|via|through)\\s+(${names})\\b`, "i");
      const alone = new RegExp(`^((${names})( logo| icon)?\\s*)+$`, "i");
      const linked = new RegExp(`[/=._-](${names})([/?&=._-]|$)`, "i");
      pick =
        pressable.find((el) => said.test(label(el))) ||
        (bare && pressable.find((el) => alone.test(label(el)))) ||
        pressable.find((el) => el.href && linked.test(el.href) && /oauth|auth|log.?in|sign.?in|sso|connect/i.test(el.href));
    } else if (what === "account") {
      const user = arg.toLowerCase();
      pick = pressable
        .filter((el) => (el.getAttribute("data-identifier") || "").toLowerCase() === user || label(el).toLowerCase().includes(user))
        .sort((a, b) => label(a).length - label(b).length)[0];
    } else if (what === "other") {
      pick = pressable.find((el) =>
        /use (another|a different) account|add (another )?account|sign in with a different account/i.test(label(el)),
      );
    } else if (what === "door") {
      const plain = (el) => label(el).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
      const said =
        /^((member|customer|account) )?(log ?in|log ?on|sign ?in|sign ?on|anmelden|einloggen|connexion|se connecter|iniciar sesi[oó]n|iniciar sess[aã]o|entrar|accedi|inloggen|aanmelden|zaloguj si[eę]|войти|вход|увійти|մուտք|giri[sş] yap|ログイン|登录|登入|로그인)( here| now)?$/u;
      const path = /(^|\/)(log-?in|log-?on|sign-?in|sign_in|signin)(\/|$)/i;
      const here = (el) => {
        if (typeof el.href !== "string" || !el.href) return false;
        const to = new URL(el.href, location.href);
        return to.host === location.host && path.test(to.pathname);
      };
      const leads = (el) => here(el) && !/sign ?up|regist|join|create|forgot|reset/i.test(plain(el));
      // lpm goes to a link without pressing it, so one a narrow window hides
      // in its menu will do; it isn't a sign the page is signed out, though.
      pick =
        pressable.find((el) => said.test(plain(el))) ||
        pressable.find(leads) ||
        (action === "spot" ? [...document.querySelectorAll("a[href]")].find(leads) : null);
    }
    if (!pick) return null;
    if (action === "find") return true;
    if (what === "door" && typeof pick.href === "string" && /^https?:/i.test(pick.href) && pick.href.split("#")[0] !== location.href.split("#")[0])
      return { href: pick.href };
    pick.scrollIntoView({ block: "center" });
    pick.setAttribute("data-lpm-fill", "press");
    const box = pick.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  }

  const el = document.querySelector(`[data-lpm-fill="${kind}"]`);
  if (!el) return false;
  if (action === "focus") {
    el.scrollIntoView({ block: "center" });
    // Enter on a form with a submit button presses that button. Once it has, a
    // code isn't sent again: sites lock an account after a few wrong ones.
    el.removeAttribute("data-lpm-sent");
    if (kind === "code" && el.form && el.form.querySelector('button:not([type]), button[type="submit"], input[type="submit"]'))
      el.form.addEventListener("submit", () => el.setAttribute("data-lpm-sent", ""), { once: true, capture: true });
    el.focus();
    if (el.select) el.select();
    return document.activeElement === el;
  }
  if (action === "tap") {
    el.click();
    return true;
  }
  if (action === "click") {
    if (el.hasAttribute("data-lpm-sent")) return false;
    const root = el.form || document;
    const buttons = [...root.querySelectorAll('button, input[type="submit"], [role="button"]')].filter(shown);
    const pick =
      buttons.find((b) => b.type === "submit") ||
      buttons.find((b) => /sign.?in|log.?in|continue|next|submit|verify/i.test(b.textContent || b.value || ""));
    if (!pick) return false;
    pick.click();
    return true;
  }
  return false;
};
