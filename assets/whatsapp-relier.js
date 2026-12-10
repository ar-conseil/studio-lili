/* Liaison du numéro WhatsApp Business de Lili (10/12/2026) : fenêtre officielle de Meta (Embedded Signup, flux
   « coexistence » : l'application WhatsApp Business reste sur le téléphone), puis la fonction « whatsapp » échange le
   code contre le jeton, abonne le studio aux messages et demande la reprise des contacts et de l'historique.
   La session est celle du studio (même site) : il faut être connectée avec son code à 6 chiffres. */
(function () {
  "use strict";
  var CFG = window.STUDIO_CONFIG || {}, bouton = document.getElementById("lancer"), etat = document.getElementById("etat"), retour = document.getElementById("retour");
  var dire = function (t, genre) { etat.textContent = t; etat.className = "etat" + (genre ? " " + genre : ""); };
  if (!CFG.url || !window.supabase) { dire("Le studio n'est pas configuré sur ce site.", "erreur"); return; }
  var db = window.supabase.createClient(CFG.url, CFG.cle, { auth: { persistSession: true, autoRefreshToken: true } });
  var session = { waba_id: null, numero_id: null };
  var appel = function (corps) {
    return db.functions.invoke("whatsapp", { body: corps }).then(function (r) {
      if (r.error) return (r.error.context && r.error.context.json ? r.error.context.json().catch(function () { return {}; }) : Promise.resolve({})).then(function (j) { throw new Error((j && j.erreur) || r.error.message); });
      return r.data;
    });
  };
  // Ce que la fenêtre de Meta annonce à la fin : compte WhatsApp Business et numéro choisis
  window.addEventListener("message", function (ev) {
    if (!/(^|\.)facebook\.com$/.test(new URL(ev.origin).hostname)) return;
    var d; try { d = typeof ev.data === "string" ? JSON.parse(ev.data) : ev.data; } catch (e) { return; }
    if (!d || d.type !== "WA_EMBEDDED_SIGNUP") return;
    if (/^FINISH/.test(d.event || "")) { session.waba_id = (d.data || {}).waba_id || null; session.numero_id = (d.data || {}).phone_number_id || null; }
    else if (d.event === "CANCEL") dire("Fenêtre fermée avant la fin" + ((d.data || {}).current_step ? " (étape « " + d.data.current_step + " »)" : "") + ". Vous pouvez recommencer.", "erreur");
    else if (d.event === "ERROR") dire("Meta signale une erreur : " + ((d.data || {}).error_message || "inconnue"), "erreur");
  });
  function charger(app) {
    window.fbAsyncInit = function () {
      window.FB.init({ appId: app.app_id, autoLogAppEvents: true, xfbml: false, version: app.version || "v27.0" });
      bouton.disabled = false; bouton.textContent = "Ouvrir la fenêtre de Meta";
    };
    var s = document.createElement("script");
    s.src = "https://connect.facebook.net/fr_FR/sdk.js"; s.async = true; s.crossOrigin = "anonymous";
    s.onerror = function () { dire("Le script de Meta n'a pas pu se charger (bloqueur de publicité ?). Désactivez-le pour cette page et rechargez.", "erreur"); };
    document.body.appendChild(s);
    bouton.onclick = function () {
      dire("");
      window.FB.login(function (rep) {
        var code = rep && rep.authResponse && rep.authResponse.code;
        if (!code) return dire("Liaison interrompue : rien n'a été relié.", "erreur");
        bouton.disabled = true; dire("Liaison en cours…");
        // Le code ne vit que 30 secondes : on l'envoie tout de suite (la fin de la fenêtre arrive parfois juste après)
        setTimeout(function () {
          appel({ action: "relier", code: code, waba_id: session.waba_id, numero_id: session.numero_id }).then(function (r) {
            dire("WhatsApp relié : " + (r.numero || "") + (r.avertissements && r.avertissements.length ? ". À vérifier : " + r.avertissements.join(" ; ") : ". Vos conversations arrivent dans le studio."), r.avertissements && r.avertissements.length ? "" : "ok");
            retour.hidden = false; bouton.hidden = true;
          }, function (e) { dire("Pas relié : " + e.message, "erreur"); bouton.disabled = false; });
        }, 1200);
      }, { config_id: app.config_id, response_type: "code", override_default_response_type: true,
        extras: { setup: {}, featureType: "whatsapp_business_app_onboarding", sessionInfoVersion: "3" } });
    };
  }
  db.auth.getSession().then(function (r) {
    if (!r.data.session) { dire("Connectez-vous d'abord au studio (avec votre code), puis revenez sur cette page.", "erreur"); retour.hidden = false; retour.textContent = "Ouvrir le studio"; return; }
    return appel({ action: "etat" }).then(function (app) {
      if (!app.app_id || !app.secret) throw new Error("collez d'abord les identifiants de l'application Meta (Réglages › Réseaux sociaux)");
      if (!app.config_id) throw new Error("collez d'abord l'identifiant de configuration WhatsApp (page WhatsApp du studio)");
      charger(app);
    });
  }).catch(function (e) { dire(e.message, "erreur"); retour.hidden = false; retour.textContent = "Revenir au studio"; });
})();
