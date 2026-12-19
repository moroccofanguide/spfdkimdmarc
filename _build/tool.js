(function(){
"use strict";
var PROVIDERS = [
  { id:"google", name:"Google Workspace", include:"include:_spf.google.com", mx:/(^|\.)(google\.com|googlemail\.com)\.?$/i,
    dkim:["Google Admin console > Apps > Google Workspace > Gmail > Authenticate email.","Generate a new record (2048-bit if your DNS host accepts it). The default selector is <code>google</code>.","Publish the TXT record shown at <code>google._domainkey</code>, then click Start authentication. <a href=\"/guides/google-workspace/\">Full Google Workspace guide</a>."], selector:"google" },
  { id:"m365", name:"Microsoft 365", include:"include:spf.protection.outlook.com", mx:/mail\.protection\.outlook\.com\.?$/i,
    dkim:["Microsoft Defender portal, in the email authentication settings, DKIM tab.","Publish the two CNAME records it gives you: <code>selector1._domainkey</code> and <code>selector2._domainkey</code>.","Back in the portal, enable DKIM signing for the domain. <a href=\"/guides/microsoft-365/\">Full Microsoft 365 guide</a>."], selector:"selector1" },
  { id:"zoho", name:"Zoho Mail", include:"include:zoho.com", same:/^include:(one\.)?zoho(mail)?\.(com|eu|in|com\.au|jp|ca|sa)$/i, mx:/(^|\.)zoho(mail)?\.(com|eu|in|com\.au|jp|ca|sa)\.?$/i,
    dkim:["Zoho Mail Admin Console > Domains > your domain > Email Configuration > DKIM.","Add a selector, copy the TXT value Zoho generates and publish it at <code>selector._domainkey</code>.","Click Verify in Zoho once the record is live, then enable DKIM. <a href=\"/guides/zoho-mail/\">Full Zoho Mail guide</a>."], selector:"" },
  { id:"ovh", name:"OVHcloud (MX Plan, Email Pro, Exchange)", include:"include:mx.ovh.com", same:/^include:mx\.ovh\.(com|ca)$/i, mx:/(^|\.)ovh\.net\.?$/i,
    dkim:["MX Plan: open the MX Plan page, choose your domain, then in the Overview tab click the red DKIM indicator. Email Pro or Exchange: Exchange page, your platform, Associated domains tab, DKIM indicator in the Diagnostic column.","If your DNS zone is at OVHcloud, the two CNAME records are added for you. Otherwise publish the two CNAMEs OVHcloud shows (selectors like <code>ovhmo…-selector1</code>).","Activation takes from 30 minutes to 24 hours. <a href=\"/guides/ovhcloud/\">Full OVHcloud guide</a>."], selector:"" }
];
var $ = function(id){ return document.getElementById(id); };
var esc = function(s){ return String(s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;"}[c];}); };

function cleanDomain(v){
  v = String(v||"").trim().toLowerCase();
  v = v.replace(/^[a-z]+:\/\//,"").replace(/^www\./,"").split(/[\/?#\s]/)[0].replace(/\.$/,"");
  if (v.indexOf("@")>=0) v = v.split("@").pop();
  return /^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(v) ? v : "";
}
function domainOrExample(){ return cleanDomain($("domain").value) || "example.com"; }

async function doh(name, type){
  var urls = [
    "https://cloudflare-dns.com/dns-query?name="+encodeURIComponent(name)+"&type="+type,
    "https://dns.google/resolve?name="+encodeURIComponent(name)+"&type="+type
  ];
  var lastErr;
  for (var i=0;i<urls.length;i++){
    try {
      var r = await fetch(urls[i], { headers:{ "accept":"application/dns-json" } });
      if (!r.ok) throw new Error("HTTP "+r.status);
      var j = await r.json();
      return j;
    } catch(e){ lastErr = e; }
  }
  throw lastErr || new Error("DNS lookup failed");
}
function txtValues(j, typeNum){
  return (j.Answer||[]).filter(function(a){ return a.type===typeNum; }).map(function(a){
    var d = a.data || "";
    var parts = d.match(/"((?:[^"\\]|\\.)*)"/g);
    return parts ? parts.map(function(p){ return p.slice(1,-1).replace(/\\"/g,'"'); }).join("") : d;
  });
}
function status(cls, title, detail){
  return '<div class="status '+cls+'"><b>'+title+'</b>'+(detail?'<div class="detail">'+detail+'</div>':'')+'</div>';
}
function record(type, host, value, id){
  return '<div class="rec"><div class="head"><div><span>Type</span> <strong>'+type+'</strong> &nbsp; <span>Host / Name</span> <strong>'+esc(host)+'</strong></div>'+
    '<button class="ghost" type="button" data-copy="'+id+'">Copy value</button></div><code id="'+id+'">'+esc(value)+'</code></div>';
}
var SKEL = '<div class="skel" aria-hidden="true"><i></i><i></i><i class="s"></i></div>';
(function(){
  var d = $("domain"), f = $("f-check");
  function v(){ var x = d.value.trim(); var ok = !x || /^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(\/.*)?$/i.test(x); d.setAttribute("aria-invalid", ok ? "false" : "true"); f.classList.toggle("bad", !ok); return ok; }
  /* Show an error when the user leaves the field, clear it as soon as the value is valid (no error while typing). */
  d.addEventListener("blur", v);
  d.addEventListener("input", function(){ if (d.getAttribute("aria-invalid") === "true") v(); });
  var s = $("selector");
  function vs(){ var ok = !s.value.trim() || /^[a-z0-9._-]+$/i.test(s.value.trim()); s.setAttribute("aria-invalid", ok ? "false" : "true"); return ok; }
  s.addEventListener("blur", vs);
  s.addEventListener("input", function(){ if (s.getAttribute("aria-invalid") === "true") vs(); });
})();
document.addEventListener("click", function(e){
  var b = e.target.closest("[data-copy]"); if(!b) return;
  var t = $(b.getAttribute("data-copy")).textContent;
  var done = function(){ var o=b.textContent; b.textContent="Copied"; setTimeout(function(){ b.textContent=o; },1200); };
  if (navigator.clipboard) navigator.clipboard.writeText(t).then(done, function(){});
});

/* Providers UI */
$("providers").innerHTML = PROVIDERS.map(function(p){
  return '<label class="chk"><input type="checkbox" value="'+p.id+'"> <span>'+esc(p.name)+'</span></label>';
}).join("");
function selected(){ return Array.prototype.slice.call(document.querySelectorAll("#providers input:checked")).map(function(i){ return i.value; }); }

function spfMechanisms(){
  var mech = [];
  selected().forEach(function(id){ var p = PROVIDERS.filter(function(x){return x.id===id;})[0]; if(p) mech.push(p.use || p.include); });
  ($("extra-inc").value||"").split(/[\s,;]+/).forEach(function(t){
    t = t.trim(); if(!t) return;
    if (!/^(include:|a\b|mx\b|ip4:|ip6:|exists:)/i.test(t)) t = "include:"+t.replace(/^include:/i,"");
    mech.push(t.toLowerCase());
  });
  ($("extra-ip").value||"").split(/[\s,;]+/).forEach(function(t){
    t = t.trim(); if(!t) return;
    if (/^\d{1,3}(\.\d{1,3}){3}(\/\d{1,2})?$/.test(t)) mech.push("ip4:"+t);
    else if (/^[0-9a-f:]+(\/\d{1,3})?$/i.test(t) && t.indexOf(":")>=0) mech.push("ip6:"+t);
  });
  return mech.filter(function(m,i){ return mech.indexOf(m)===i; });
}
function renderSpf(){
  var mech = spfMechanisms();
  var out = "";
  if (!mech.length){ $("r-spf").innerHTML = '<p class="note">Select at least one service to generate your record.</p>'; renderDkimHelp(); return; }
  var value = "v=spf1 " + mech.join(" ") + " " + $("spf-all").value;
  var lookups = mech.filter(function(m){ return /^(include:|a\b|mx\b|exists:)/.test(m); }).length;
  out += record("TXT", "@", value, "c-spf");
  out += '<p class="note">Replace any existing <code>v=spf1</code> record with this one: a domain must have only one.</p>';
  if (lookups > 10) out += status("bad","Too many DNS lookups","This record needs more than 10 lookups and will fail SPF. Remove services you no longer use.");
  else if (lookups > 6) out += status("warn","Close to the 10-lookup limit","Each include can trigger extra lookups of its own. Check the final count with a full SPF validator.");
  $("r-spf").innerHTML = out;
  renderDkimHelp();
}
["extra-inc","extra-ip","spf-all"].forEach(function(id){ $(id).addEventListener("input", renderSpf); });
$("providers").addEventListener("change", renderSpf);

function renderDkimHelp(){
  var ids = selected();
  if (!ids.length){ $("dkim-help").innerHTML = '<p class="note">Select your services in step 2 to see where to create their DKIM keys.</p>'; return; }
  $("dkim-help").innerHTML = ids.map(function(id){
    var p = PROVIDERS.filter(function(x){return x.id===id;})[0];
    return '<details open><summary>'+esc(p.name)+'</summary><ul class="steps">'+p.dkim.map(function(s){return "<li>"+s+"</li>";}).join("")+'</ul></details>';
  }).join("");
  if (!$("selector").value){ var p0 = PROVIDERS.filter(function(x){return x.id===ids[0];})[0]; if (p0 && p0.selector) $("selector").placeholder = "DKIM selector, e.g. "+p0.selector; }
}

function renderDmarc(){
  var d = domainOrExample();
  var v = "v=DMARC1; p=" + $("dm-p").value;
  var rua = ($("dm-rua").value||"").trim();
  if (rua) v += "; rua=mailto:" + rua.replace(/^mailto:/i,"");
  var out = record("TXT", "_dmarc", v, "c-dmarc");
  out += '<p class="note">Host is <code>_dmarc</code> (some DNS panels want the full name <code>_dmarc.'+esc(d)+'</code>).</p>';
  if (rua && rua.split("@").pop().toLowerCase() !== d && cleanDomain($("domain").value))
    out += status("warn","Reports go to another domain","That domain must publish an authorization record, otherwise reports will not be delivered.");
  $("r-dmarc").innerHTML = out;
}
["dm-p","dm-rua"].forEach(function(id){ $(id).addEventListener("input", renderDmarc); });

/* Les réglages n'apparaissent qu'après un contrôle, ou à la demande */
function openBuilders(){ $("builders").classList.add("open"); $("b-open").parentNode.hidden = true; }
function openFromHash(){ var h = location.hash; if (/^#(builders|h-spf|h-dkim|h-dmarc)$/.test(h)){ openBuilders(); var el = $(h.slice(1)); if (el) el.scrollIntoView(); } }
$("b-open").addEventListener("click", function(){ openBuilders(); $("h-spf").scrollIntoView(); });
document.addEventListener("click", function(e){ var a = e.target.closest('a[href*="#h-"]'); if (a){ openBuilders(); } });
window.addEventListener("hashchange", openFromHash);
openFromHash();
function stamp(name, word, cls){
  return '<li><svg viewBox="0 0 120 120" aria-hidden="true" class="'+cls+'"><circle cx="60" cy="60" r="55" stroke-width="4"'+(cls==="bad"?' stroke-dasharray="9 6"':'')+'/><circle cx="60" cy="60" r="45" stroke-width="1.5"/><text x="60" y="58" class="n">'+name+'</text><text x="60" y="80" class="w">'+word+'</text></svg><p class="vh">'+name+' '+word.toLowerCase()+'</p></li>';
}

/* Step 1: check */
$("f-check").addEventListener("submit", async function(e){
  e.preventDefault();
  var d = cleanDomain($("domain").value);
  if (!d){ $("r-check").innerHTML = status("bad","Enter a valid domain","For example: example.com"); $("domain").setAttribute("aria-invalid","true"); $("domain").focus(); return; }
  $("domain").value = d;
  var b = $("b-check"); b.disabled = true; b.textContent = "Checking…"; $("r-check").innerHTML = SKEL;
  try {
    var res = await Promise.all([doh(d,"MX"), doh(d,"TXT"), doh("_dmarc."+d,"TXT")]);
    var mx = (res[0].Answer||[]).filter(function(a){return a.type===15;}).map(function(a){ return a.data.split(" ").pop(); });
    var spfs = txtValues(res[1],16).filter(function(t){ return /^v=spf1(\s|$)/i.test(t); });
    var dmarcs = txtValues(res[2],16).filter(function(t){ return /^v=DMARC1/i.test(t); });
    var out = "";
    if (res[0].Status === 3) out += status("bad","Domain not found","This domain does not exist in DNS.");
    else if (!mx.length) out += status("warn","No MX record","This domain cannot receive email. That is fine for a send-only domain.");
    else if (mx.length === 1 && mx[0] === ".") out += status("ok","Null MX: no incoming mail","This domain declares that it receives no email (RFC 7505).");
    else out += status("ok","MX found", mx.map(esc).join("<br>"));
    if (!spfs.length) out += status("bad","No SPF record","Generate one in step 2 and publish it as a TXT record on @.");
    else if (spfs.length > 1) out += status("bad","Several SPF records","Only one is allowed, so SPF fails. Merge them into the record from step 2.<br>"+spfs.map(esc).join("<br>"));
    else {
      var s = spfs[0];
      var cls = /\+all\b/.test(s) ? "bad" : (/[~-]all\b/.test(s) ? "ok" : "warn");
      var msg = /\+all\b/.test(s) ? "+all lets anyone send as you. Replace it." : (/[~-]all\b/.test(s) ? "" : "No ~all or -all at the end: unlisted senders are not flagged.");
      out += status(cls, cls==="ok" ? "SPF found" : "SPF needs attention", esc(s)+(msg?"<br>"+msg:""));
    }
    if (!dmarcs.length) out += status("bad","No DMARC record","Generate one in step 4 and publish it on _dmarc.");
    else {
      var dm = dmarcs[0], p = (dm.match(/;\s*p=(\w+)/i)||[])[1];
      out += status(p==="none" ? "warn" : "ok", p==="none" ? "DMARC found (monitoring only)" : "DMARC found", esc(dm)+(p==="none"?"<br>p=none does not protect your domain yet: move to quarantine once reports look clean.":""));
    }
    var todo = (out.match(/class="status (bad|warn)"/g)||[]).length;
    if (res[0].Status !== 3 && !dmarcs.length) out += record("TXT", "_dmarc", "v=DMARC1; p=none", "c-fix");
    if (todo) out += '<p class="hire"><span>Prefer not to edit DNS yourself?</span><a class="btn" href="/setup-service/">Get my free audit</a><small>We fix SPF, DKIM and DMARC from 49 € / $49 per domain. You only pay if you go ahead.</small></p>';
    if (res[0].Status !== 3){
      var spfState = !spfs.length ? ["MISSING","bad"] : spfs.length > 1 ? ["SEVERAL","bad"] : /\+all\b/.test(spfs[0]) ? ["OPEN","bad"] : /[~-]all\b/.test(spfs[0]) ? ["FOUND","ok"] : ["CHECK","warn"];
      var dmState = !dmarcs.length ? ["MISSING","bad"] : /;\s*p=none\b/i.test(dmarcs[0]) ? ["MONITOR","warn"] : ["FOUND","ok"];
      out = '<ul class="marks">' + stamp("MX", mx.length ? "FOUND" : "NONE", mx.length ? "ok" : "warn") + stamp("SPF", spfState[0], spfState[1]) + stamp("DMARC", dmState[0], dmState[1]) + '</ul>' + out;
    }
    if (res[0].Status !== 3) out = '<p class="verdict"><b>'+(todo ? todo+' of 3' : '3 of 3')+'</b><span>'+(todo ? (todo===1?'check needs':'checks need')+' attention' : 'checks passed')+' (MX, SPF, DMARC)</span></p>' + out;
    $("r-check").innerHTML = out;
    $("example").hidden = true; openBuilders();
    var detected = [];
    var tokens = spfs.length===1 ? spfs[0].toLowerCase().split(/\s+/) : [];
    PROVIDERS.forEach(function(p){
      p.use = tokens.filter(function(t){ return p.same && p.same.test(t); })[0];
      var hit = !!p.use || mx.some(function(h){ return p.mx.test(h); }) || spfs.some(function(s){ return s.toLowerCase().indexOf(p.include)>=0; });
      if (hit) detected.push(p.id);
    });
    document.querySelectorAll("#providers input").forEach(function(i){ i.checked = detected.indexOf(i.value)>=0; });
    $("extra-inc").value = ""; $("extra-ip").value = ""; $("spf-all").value = "~all";
    if (spfs.length===1){
      var known = PROVIDERS.map(function(p){return p.use || p.include;});
      var extras = spfs[0].split(/\s+/).slice(1).filter(function(t){ return !/^[~+?-]?all$/i.test(t) && known.indexOf(t.toLowerCase())<0 && !/^(ip4|ip6):/i.test(t); });
      var ips = spfs[0].split(/\s+/).filter(function(t){ return /^(ip4|ip6):/i.test(t); }).map(function(t){ return t.slice(4); });
      if (extras.length) $("extra-inc").value = extras.join(" ");
      if (ips.length) $("extra-ip").value = ips.join(", ");
      if (/\s-all\b/.test(spfs[0])) $("spf-all").value = "-all";
    }
    renderSpf(); renderDmarc();
  } catch(err){
    openBuilders(); $("r-check").innerHTML = status("bad","DNS lookup failed","Check your connection and try again. ("+esc(err.message)+")");
  } finally { b.disabled = false; b.textContent = "See my records"; }
});

/* Step 3: verify DKIM */
$("f-dkim").addEventListener("submit", async function(e){
  e.preventDefault();
  var d = cleanDomain($("domain").value);
  var sel = ($("selector").value||"").trim().toLowerCase().replace(/\._domainkey.*$/,"");
  if (!d){ $("r-dkim").innerHTML = status("bad","Enter your domain in step 1 first",""); return; }
  if (!/^[a-z0-9._-]+$/.test(sel)){ $("r-dkim").innerHTML = status("bad","Enter a DKIM selector","Your provider shows it in its DKIM settings, for example google or selector1."); $("selector").setAttribute("aria-invalid","true"); $("selector").focus(); return; }
  var b = $("b-dkim"); b.disabled = true; b.textContent = "Checking…"; $("r-dkim").innerHTML = SKEL;
  var name = sel+"._domainkey."+d;
  try {
    var j = await doh(name,"TXT");
    var cname = (j.Answer||[]).filter(function(a){return a.type===5;}).map(function(a){return a.data;});
    var keys = txtValues(j,16).filter(function(t){ return /(^|;)\s*(v=DKIM1|k=|p=)/i.test(t); });
    if (keys.length){
      var empty = keys.some(function(k){ return /(^|;)\s*p=\s*(;|$)/i.test(k); });
      $("r-dkim").innerHTML = empty ? status("bad","DKIM key revoked","The record exists but its p= value is empty: "+esc(name))
        : status("ok","DKIM record found", esc(name)+(cname.length?"<br>via CNAME "+esc(cname.join(" → ")):"")+"<br>"+esc(keys[0].slice(0,120))+(keys[0].length>120?"…":""));
    } else if (cname.length){
      $("r-dkim").innerHTML = status("warn","CNAME found, key not reachable yet", esc(name)+" → "+esc(cname.join(" → "))+"<br>If you just enabled DKIM, your provider may still be publishing the key.");
    } else {
      $("r-dkim").innerHTML = status("bad","No DKIM record at "+esc(name),"Check the selector name in your provider's DKIM settings, then publish the record it gives you.");
    }
  } catch(err){
    $("r-dkim").innerHTML = status("bad","DNS lookup failed","Try again in a moment. ("+esc(err.message)+")");
  } finally { b.disabled = false; b.textContent = "Check my DKIM key"; }
});

renderSpf(); renderDmarc();

/* WebMCP: the same read-only checks, exposed to AI agents running in the browser */
try {
  var mc = document.modelContext || navigator.modelContext;
  if (mc && mc.registerTool) {
    var ac = new AbortController();
    var dom = { type: "string", description: "Domain name, for example example.com" };
    mc.registerTool({
      name: "check_email_auth",
      description: "Look up a domain's MX, SPF and DMARC records in public DNS and list problems (missing record, several SPF records, +all, DMARC p=none).",
      inputSchema: { type: "object", properties: { domain: dom }, required: ["domain"] },
      annotations: { readOnlyHint: true },
      execute: async function(a){
        var d = cleanDomain(a && a.domain);
        if (!d) throw new Error("Enter a valid domain, for example example.com");
        var res = await Promise.all([doh(d,"MX"), doh(d,"TXT"), doh("_dmarc."+d,"TXT")]);
        var mx = (res[0].Answer||[]).filter(function(x){return x.type===15;}).map(function(x){ return x.data.split(" ").pop(); });
        var spfs = txtValues(res[1],16).filter(function(t){ return /^v=spf1(\s|$)/i.test(t); });
        var dmarcs = txtValues(res[2],16).filter(function(t){ return /^v=DMARC1/i.test(t); });
        var p = dmarcs.length ? ((dmarcs[0].match(/;\s*p=(\w+)/i)||[])[1]||"").toLowerCase() : null;
        var issues = [];
        if (res[0].Status === 3) issues.push("Domain not found in DNS.");
        if (!mx.length) issues.push("No MX record: the domain cannot receive email (fine for a send-only domain).");
        if (!spfs.length) issues.push("No SPF record.");
        if (spfs.length > 1) issues.push("Several SPF records: only one is allowed, so SPF fails. Merge them.");
        if (spfs.length === 1 && /\+all\b/.test(spfs[0])) issues.push("SPF ends with +all: anyone can send as this domain.");
        if (spfs.length === 1 && !/[~+?-]all\b/.test(spfs[0])) issues.push("SPF has no ~all or -all at the end.");
        if (!dmarcs.length) issues.push("No DMARC record at _dmarc."+d+".");
        if (p === "none") issues.push("DMARC p=none only monitors: move to quarantine, then reject, once reports are clean.");
        var r = { domain: d, mx: mx, spf: spfs, dmarc: dmarcs, dmarc_policy: p, issues: issues, status: issues.length ? "needs_attention" : "ok" };
        return { content: [{ type: "text", text: JSON.stringify(r) }] };
      }
    }, { signal: ac.signal });
    mc.registerTool({
      name: "check_dkim",
      description: "Look up the DKIM key at <selector>._domainkey.<domain> and say whether it exists, is revoked (empty p=) or is a pending CNAME.",
      inputSchema: { type: "object", properties: { domain: dom, selector: { type: "string", description: "DKIM selector, for example google or selector1" } }, required: ["domain","selector"] },
      annotations: { readOnlyHint: true },
      execute: async function(a){
        var d = cleanDomain(a && a.domain), sel = String((a && a.selector)||"").trim().toLowerCase().replace(/\._domainkey.*$/,"");
        if (!d || !/^[a-z0-9._-]+$/.test(sel)) throw new Error("Give a valid domain and DKIM selector");
        var name = sel+"._domainkey."+d, j = await doh(name,"TXT");
        var cname = (j.Answer||[]).filter(function(x){return x.type===5;}).map(function(x){return x.data;});
        var keys = txtValues(j,16).filter(function(t){ return /(^|;)\s*(v=DKIM1|k=|p=)/i.test(t); });
        var st = keys.length ? (keys.some(function(k){ return /(^|;)\s*p=\s*(;|$)/i.test(k); }) ? "revoked" : "ok") : (cname.length ? "cname_pending" : "missing");
        return { content: [{ type: "text", text: JSON.stringify({ name: name, status: st, cname: cname, record: keys[0] || null }) }] };
      }
    }, { signal: ac.signal });
  }
} catch(e){}

/* Prefill from ?d=example.com (links from the guides) */
try {
  var qd = new URLSearchParams(location.search).get("d");
  if (qd && cleanDomain(qd)){
    $("domain").value = cleanDomain(qd);
    $("f-check").requestSubmit ? $("f-check").requestSubmit() : $("b-check").click();
  }
} catch(e){}
})();
