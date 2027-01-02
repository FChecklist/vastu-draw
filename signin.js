/* Project VDRW. Change CHG-VDRW-20270102-002. Date 2027-01-02.
   Purpose: the sign-in screen (e-mail, then a one-time code). Once signed in, the phone remembers it, so the app opens at once,
   with or without internet. Drawings and photos are not touched: only the e-mail address and the code are sent.
   This is the app's front door, not a lock on files: the app's files are public and the drawings are already on the phone. */
(() => {
  const KEY = "vdrw-signed-in", box = document.getElementById("signin");
  if (!box) return;
  const $ = id => document.getElementById(id);
  const wide = matchMedia("(min-width:1000px)");   // laptops see only the "made for phones" note (app.css)
  let signed = false, email = "";
  try { signed = localStorage.getItem(KEY) === "1"; } catch (e) {}

  const open = () => { if (!signed && !wide.matches && !box.open) box.showModal(); };
  const remember = yes => {
    signed = yes;
    try { if (yes) localStorage.setItem(KEY, "1"); else localStorage.removeItem(KEY); } catch (e) {}
    if (yes) { if (box.open) box.close(); } else open();
  };
  box.addEventListener("cancel", e => e.preventDefault());
  box.addEventListener("close", () => open());     // the screen stays until signed in
  wide.addEventListener("change", () => { if (wide.matches) { if (box.open) box.close(); } else open(); });

  const say = text => { $("signinMsg").textContent = text; };
  const step = which => {
    $("signinEmailForm").hidden = which !== "email";
    $("signinCodeForm").hidden = which !== "code";
    $(which === "code" ? "signinCode" : "signinEmail").focus();
  };
  async function call(name, body) {
    const r = await fetch("/api/auth/" + name, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
    return { status: r.status, body: await r.json().catch(() => null) };
  }
  const WHY = {
    bad_email: "Check the e-mail address.",
    wrong_code: "That code did not work. Check it, or ask for a new one.",
    rate_limited: "Too many tries. Wait an hour, then try again.",
    mail_failed: "The code could not be sent. Try again."
  };
  async function submit(form, name, body, then) {
    const buttons = form.querySelectorAll("button");
    buttons.forEach(b => b.disabled = true);
    say("Please wait...");
    try {
      const a = await call(name, body);
      if (a.body && a.body.ok) { say(""); then(); }
      else say(WHY[a.body && a.body.error] || "Sign-in is not available just now. Try again later.");
    } catch (e) { say("No internet. Connect, then try again."); }
    buttons.forEach(b => b.disabled = false);
  }
  const askCode = form => submit(form, "start", { email }, () => {
    $("signinSent").textContent = "A code was sent to " + email + ". It works for 15 minutes.";
    $("signinCode").value = "";
    step("code");
  });
  $("signinEmailForm").addEventListener("submit", e => { e.preventDefault(); email = $("signinEmail").value.trim(); askCode(e.target); });
  $("signinCodeForm").addEventListener("submit", e => {
    e.preventDefault();
    submit(e.target, "verify", { email, code: $("signinCode").value.replace(/\s/g, "") }, () => remember(true));
  });
  $("signinAgain").addEventListener("click", () => askCode($("signinCodeForm")));
  $("signinOther").addEventListener("click", () => { say(""); step("email"); });

  open();
  /* ask the server. Only a clear "not signed in" signs the phone out; no internet or a server fault changes nothing. */
  call("me").then(a => {
    if (a.status === 200 && a.body && typeof a.body.signedIn === "boolean") remember(a.body.signedIn);
  }).catch(() => { if (!signed) say("Connect to the internet to sign in."); });
})();
