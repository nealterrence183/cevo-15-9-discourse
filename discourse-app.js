/* ©€vO 15⁹ Discourse — standalone app UI (build #2). Offline, no network. */
(function () {
  "use strict";
  var D = window.CEVO_DISCOURSE;
  var engine = D.createEngine();
  var selected = {};
  var speechOn = false;

  function el(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function download(name, obj) {
    var blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }

  /* ---- static panels ---- */
  el("governors").textContent = D.GOVERNORS.join(" · ");
  el("version").textContent = "engine " + D.version;
  el("locks").innerHTML = D.LOCK_CONSTRAINTS.map(function (c) {
    return "<li>" + esc(c) + "</li>";
  }).join("");
  el("precedence").innerHTML = D.PRECEDENCE.map(function (c) {
    return "<li>" + esc(c) + "</li>";
  }).join("");
  el("owners").innerHTML = D.OWNER_PERSONAS.map(function (o) {
    return "<tr><td>" + esc(o.space) + "</td><td><strong>" + esc(o.owner) +
           "</strong></td><td>" + esc(o.why) + "</td></tr>";
  }).join("");
  el("gates").innerHTML = D.GATES.map(function (g) {
    return "<li><strong>Gate " + g.n + " — " + esc(g.name) + "</strong>: " + esc(g.note) + "</li>";
  }).join("");
  el("cast").innerHTML = D.PERSONAS.map(function (p) {
    return '<span class="chip" style="border-color:' + p.color + '">' +
           '<i style="background:' + p.color + '"></i>' + esc(p.name) +
           ' <small>' + esc(p.role) + "</small></span>";
  }).join("");

  var variantSel = el("variant");
  D.EL05_VARIANTS.forEach(function (v) {
    var o = document.createElement("option");
    o.value = v.id; o.textContent = v.name; variantSel.appendChild(o);
  });
  variantSel.addEventListener("change", function () { engine.setVariant(variantSel.value); });
  el("adult").addEventListener("change", function () { engine.setAdultNarration(el("adult").checked); });
  el("speech").addEventListener("change", function () {
    speechOn = el("speech").checked;
    if (!speechOn && window.speechSynthesis) speechSynthesis.cancel();
  });

  /* ---- ticket ledger + multi-select ---- */
  function renderTickets() {
    el("tickets").innerHTML = D.TICKETS.map(function (t) {
      var parked = engine.state.parked[t.id];
      return '<label class="ticket' + (parked ? " parked" : "") + '">' +
        '<input type="checkbox" data-ticket="' + t.id + '"' +
        (selected[t.id] ? " checked" : "") + "> " +
        "<strong>" + t.id + "</strong> " + esc(t.title) +
        ' <span class="status s-' + t.status + '">' + t.status + "</span>" +
        (parked ? ' <span class="status s-PARKED">PARKED</span>' : "") +
        "<small>" + esc(t.note) + "</small></label>";
    }).join("");
    Array.prototype.forEach.call(el("tickets").querySelectorAll("input[data-ticket]"), function (cb) {
      cb.addEventListener("change", function () { selected[cb.dataset.ticket] = cb.checked; });
    });
  }
  renderTickets();

  el("selectAll").addEventListener("click", function () {
    D.TICKETS.forEach(function (t) { selected[t.id] = true; }); renderTickets();
  });
  el("runAll").addEventListener("click", function () {
    var ids = D.TICKETS.filter(function (t) { return selected[t.id]; })
                       .map(function (t) { return t.id; });
    if (!ids.length) { note("Nothing selected — select tickets first."); return; }
    ids.forEach(function (id) {
      var t = D.TICKETS.filter(function (x) { return x.id === id; })[0];
      run(t.id + " " + t.title + " (" + t.status + ")", null);
    });
  });
  el("parkAll").addEventListener("click", function () {
    var ids = Object.keys(selected).filter(function (k) { return selected[k]; });
    if (!ids.length) { note("Nothing selected to park."); return; }
    ids.forEach(function (id) { engine.park(id); });
    note("Parked and logged (never dropped): " + ids.join(", "));
    renderTickets(); renderLedger();
  });
  el("savePacket").addEventListener("click", function () {
    var ids = Object.keys(selected).filter(function (k) { return selected[k]; });
    var packet = engine.savePacket(ids);
    download("cevo-15-9-packet.json", packet);
    note("Packet saved: " + (ids.join(", ") || "no tickets") + " · round " + packet.round);
    renderLedger();
  });

  /* ---- discourse floor ---- */
  function note(msg) { el("note").textContent = msg; }

  function speak(turns) {
    if (!speechOn || !window.speechSynthesis) return;
    speechSynthesis.cancel();
    turns.filter(function (t) { return t.kind === "turn"; }).forEach(function (t) {
      var u = new SpeechSynthesisUtterance(t.name + ". " + t.text);
      u.pitch = t.pitch; u.rate = t.rate;
      speechSynthesis.speak(u);
    });
  }

  function renderRound(r) {
    var html = '<div class="round"><div class="roundhead">Round ' + r.round +
      " · " + esc(r.topic || "") +
      (r.steering ? " · steered: " + esc(r.steering) : "") +
      " · freshness " + r.freshness + " · momentum " + r.momentum +
      " · drift " + r.drift + "</div>";
    r.turns.forEach(function (t) {
      if (t.kind === "stage") html += '<div class="stage">' + esc(t.text) + "</div>";
      else if (t.kind === "beat") html += '<div class="beat">' + esc(t.text) + "</div>";
      else html += '<div class="turn" style="border-left-color:' + t.color + '">' +
        '<div class="who"><strong style="color:' + t.color + '">' + esc(t.name) +
        "</strong> <small>" + esc(t.role) + '</small> <span class="move">' +
        esc(t.moveLabel) + "</span></div><p>" + esc(t.text) + "</p></div>";
    });
    html += '<div class="gatestamps">' + r.gates.map(function (g) {
      return "<div>Gate " + g.gate + " · " + esc(g.detail) + "</div>";
    }).join("") + "</div></div>";
    el("floor").insertAdjacentHTML("afterbegin", html);
    el("freshBar").style.width = r.freshness + "%";
    el("momBar").style.width = r.momentum + "%";
    el("driftBar").style.width = r.drift + "%";
    speak(r.turns);
  }

  function renderElicitations(list, append) {
    var box = el("elicitations");
    if (!append) box.innerHTML = "";
    var group = document.createElement("div");
    group.className = "egroup";
    list.forEach(function (e) {
      var b = document.createElement("button");
      b.className = "elicit"; b.textContent = e.label;
      b.addEventListener("click", function () { run(null, e.steer); });
      group.appendChild(b);
    });
    box.appendChild(group);
  }

  function renderLedger() {
    el("ledger").innerHTML = engine.state.ledger.slice(-30).reverse().map(function (e) {
      return "<div><small>" + esc(e.t) + "</small> R" + e.round +
             " · Gate " + e.gate + " · " + esc(e.detail) + "</div>";
    }).join("") || "<div>No stamps yet — run a round.</div>";
  }
  renderLedger();

  function run(topic, steering) {
    var r = engine.runRound(topic, steering);
    renderRound(r);
    renderElicitations(r.elicitations, false);
    renderLedger();
    note("Round " + r.round + " stamped through all five gates.");
  }

  el("run").addEventListener("click", function () {
    var topic = el("topic").value.trim();
    run(topic || null, null);
  });
  el("topic").addEventListener("keydown", function (ev) {
    if (ev.key === "Enter") el("run").click();
  });
  el("stack").addEventListener("click", function () {
    renderElicitations(engine.moreElicitations(), true);
  });
  el("exportLedger").addEventListener("click", function () {
    download("cevo-telemetry-ledger.json", engine.exportLedger());
  });
  Array.prototype.forEach.call(document.querySelectorAll("[data-topic]"), function (b) {
    b.addEventListener("click", function () {
      el("topic").value = b.dataset.topic; run(b.dataset.topic, null);
    });
  });
})();
