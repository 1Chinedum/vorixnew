/* VORIX admin: Settings (change password). */
"use strict";

/* ---------------- Settings: change password only ---------------- */
Pages.settings = async function (root) {
  root.innerHTML = `<div class="head"><div><h1>Change password</h1></div></div>
  <div class="card"><div class="grid2"><div class="f"><label>New password</label><input type="password" id="np" autocomplete="new-password" minlength="10"></div><div class="f"><label>Confirm new password</label><input type="password" id="np2" autocomplete="new-password"></div></div><button class="btn" id="chg">Change password</button></div>`;
  $("#chg", root).onclick = ev => busy(ev.target, async () => {
    const a = $("#np", root).value, b = $("#np2", root).value;
    if (a.length < 10) throw new Error("Use at least 10 characters."); if (a !== b) throw new Error("The two passwords do not match.");
    const { error } = await sb.auth.updateUser({ password: a }); if (error) throw new Error(error.message);
    $("#np", root).value = $("#np2", root).value = ""; ok("Password changed");
  });
};
