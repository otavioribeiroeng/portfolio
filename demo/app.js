(function(){
"use strict";
/* ================= estado ================= */
const COLS = ["clientes","orcamentos","pedidos","sacolas","costureiras","inspecoes","ocorrencias","lancamentos","extrato"];
const S = {config:{meta:450, pecasSacola:49, pecasPacote:8}}; COLS.forEach(c => S[c] = {});
let MODE = "loading", sb = null, canWrite = true, userName = "", ROLE = null, SESSION = null, canal = null, VER = 0, PROD_TOKEN = null;
const touch = () => { VER++; };
const ui = {q:"", alerts:false, per:"mes", mes:null, sacStatus:"", sacEt:"", sacPed:"", sacMod:"", sacCor:"", sacBusca:"", sacPer:"30", sacLim:20, semana:0, estTab:"movs", movPer:"15", movTipo:"", relTab:"func", relPer:"mes", relCost:"", finSt:"", concTab:"extrato", semSel:0, relSel:null, qualSel:null, cliSel:null,
  cTab:"inicio", cSac:null};
const LS_KEY = "luot-sacolas-local-v1";
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const uid = () => Math.random().toString(36).slice(2,10) + Date.now().toString(36).slice(-4);
const now = () => Date.now();
const DAY = 86400000;
const lsGet = k => { try { return localStorage.getItem(k) } catch(e){ return null } };
const lsSet = (k,v) => { try { localStorage.setItem(k,v) } catch(e){} };
const lsDel = k => { try { localStorage.removeItem(k) } catch(e){} };


/* ---------- histórico de alterações da gestão (quem mudou o quê e quando) ---------- */
let AUD = {itens:[]}, audFila = [], audT = null;
const CAMPO = {entrega:"data de entrega", liberadoDia:"liberação do dia", ordemDia:"ordem no dia", semana:"grupo semanal", itens:"peças e preços", valor:"valor", status:"situação", pago:"pagamento",
  pagoEm:"data do pagamento", vencimento:"vencimento", nome:"nome", ativa:"ativa/inativa", clienteId:"cliente", produto:"produto", pecas:"quantidade de peças", linkCliente:"link do cliente",
  atividades:"etapas", semanas:"grupos semanais", valorEtapa:"valores por etapa", etapasTipo:"etapas por tipo", modelos:"modelos", empresa:"dados da empresa", meta:"meta diária", resultado:"resultado",
  itensQ:"itens", fotos:"fotos", resolvidaEm:"aviso resolvido", lancId:"conciliação", descricao:"descrição", categoria:"categoria", telefone:"telefone", contato:"contato", passosOk:"primeiros passos", avisoSom:"som dos avisos"};
const IGN = ["v", "touched", "fechada", "fechadaEm", "ultimoBackup"];
function descrAud(col, d){ d = d || {};
  return ({pedidos:() => "Pedido #" + d.numero, clientes:() => "Cliente " + (d.nome || ""), costureiras:() => "Costureira " + (d.nome || ""), orcamentos:() => "Orçamento " + (d.numero || ""),
    lancamentos:() => (d.tipo === "pagar" ? "Conta a pagar" : "Conta a receber") + " · " + (d.descricao || "") + " · " + brl(d.valor), sacolas:() => "Pacote " + (d.codigo || ""), inspecoes:() => "Inspeção de qualidade",
    ocorrencias:() => "Ocorrência · " + (d.tipo || "") + (d.costureira ? " · " + cName(d.costureira) : ""), extrato:() => "Extrato · " + (d.descricao || ""), config:() => "Configurações"}[col] || (() => col))(); }
const fmtAud = (k, v) => v == null || v === "" ? "vazio" : /entrega|vencimento|liberadoDia|semana/.test(k) && typeof v === "string" ? dBRy(v) : typeof v === "boolean" ? (v ? "sim" : "não") : typeof v === "number" && /valor/.test(k) ? brl(v) : String(v).slice(0, 40);
function auditar(acao, col, id, antes, depois){
  if (!canWrite || MODE === "loading") return;
  let det = "";
  if (acao === "alterou"){ antes = antes || {}; depois = depois || {};
    const ks = [...new Set(Object.keys(antes).concat(Object.keys(depois)))].filter(k => !IGN.includes(k) && JSON.stringify(antes[k]) !== JSON.stringify(depois[k]));
    if (!ks.length) return;
    const SEMC = {pago:"pago", nf:"nota fiscal", dataPagto:"data do pagamento", despPrev:"despesa prevista", despReal:"despesa real"};
    det = ks.slice(0, 5).map(k => {
      if (k === "linkCliente") return depois[k] ? "criou o link de acompanhamento do cliente" : "desativou o link do cliente";
      if (k === "semanas"){ const A = antes[k] || {}, B = depois[k] || {}; return Object.keys(Object.assign({}, A, B)).filter(w => JSON.stringify(A[w]) !== JSON.stringify(B[w])).map(w => { const x = A[w] || {}, y = B[w] || {};
        return `Semana ${semNum(w)} (${dBR(w)}): ` + Object.keys(SEMC).filter(c => x[c] !== y[c]).map(c => `${SEMC[c]} ${fmtAud(c, x[c])} → ${fmtAud(c, y[c])}`).join(", "); }).join(" · "); }
      return typeof antes[k] === "object" || typeof depois[k] === "object" ? (CAMPO[k] || k) : `${CAMPO[k] || k}: ${fmtAud(k, antes[k])} → ${fmtAud(k, depois[k])}`; }).filter(Boolean).join(" · ");
  }
  audFila.push({t:now(), u:userName || "Gestão", acao, col, id, txt:descrAud(col, acao === "apagou" ? antes : depois), det});
  clearTimeout(audT); audT = setTimeout(gravarAud, 1200);
}
function auditarTxt(txt){ audFila.push({t:now(), u:userName || "Gestão", acao:"sistema", col:"", id:"", txt, det:""}); clearTimeout(audT); audT = setTimeout(gravarAud, 300); }
async function gravarAud(){
  if (!audFila.length) return; const novos = audFila.splice(0).reverse();
  if (MODE === "db"){ let atual = AUD; try { const {data} = await sb.from("config").select("data").eq("id", "auditoria").maybeSingle(); if (data && data.data) atual = data.data; } catch(e){}
    AUD = {itens: novos.concat(atual.itens || []).slice(0, 800)}; const {error} = await sb.from("config").upsert({id:"auditoria", data:AUD}); if (error) console.error(error); }
  else { AUD = {itens: novos.concat(AUD.itens || []).slice(0, 800)}; lsSet(LS_KEY + "-aud", JSON.stringify(AUD)); }
  if (route() === "historico") scheduleRender();
}

/* ---------- dados (Supabase) ---------- */
async function put(col, id, data){
  const existia = col === "config" ? true : !!S[col][id], antes = col === "config" ? S.config : S[col][id];
  auditar(existia ? "alterou" : "criou", col, id, antes, data);
  if (col === "config") S.config = data; else S[col][id] = data;
  touch(); render();
  if (MODE === "db"){
    const row = {id: col === "config" ? "geral" : id, data};
    const {error} = existia ? await sb.from(col).upsert(row) : await sb.from(col).insert(row);
    if (error) fail(error);
  } else saveLocal();
}
async function patch(col, id, data){
  const cur = S[col][id]; if (!cur) return;
  auditar("alterou", col, id, cur, Object.assign({}, cur, data));
  if (col === "sacolas") return mudarSacola(id, raw => Object.assign(raw, data));
  const next = Object.assign({}, cur, data); S[col][id] = next; touch(); render();
  if (MODE === "db"){ const {error} = await sb.from(col).update({data:next}).eq("id", id); if (error) fail(error); } else saveLocal();
}
async function del(col, id){
  auditar("apagou", col, id, S[col][id], null);
  delete S[col][id]; touch(); render();
  if (MODE === "db"){ const {error} = await sb.from(col).delete().eq("id", id); if (error) fail(error); } else saveLocal();
}
function fail(e){
  console.error(e);
  if (e && (e.code === "42501" || /row-level security|permission/i.test(e.message||""))) toast("Você não tem permissão para essa ação.");
  else toast("Não foi possível salvar. Verifique a conexão e tente de novo.");
}
function saveLocal(){ lsSet(LS_KEY, JSON.stringify(S)); }
let rTimer = null; function scheduleRender(){ clearTimeout(rTimer); rTimer = setTimeout(render, 80); }
async function boot(){
  render();
  let cfg = null;
  /* demonstração: sem banco */
  if (cfg && cfg.url && cfg.anonKey && window.supabase){
    sb = window.supabase.createClient(cfg.url, cfg.anonKey, {auth:{persistSession:true, autoRefreshToken:true}});
    MODE = "db";
    const {data} = await sb.auth.getSession();
    await aplicarSessao(data.session);
    sb.auth.onAuthStateChange((ev, sess) => {
      if (ev === "SIGNED_OUT") aplicarSessao(null);
      else if (ev === "SIGNED_IN" && (!SESSION || !sess || SESSION.user.id !== sess.user.id)) aplicarSessao(sess);
      else if (sess) SESSION = sess;
    });
  } else {
    MODE = "local"; ROLE = "admin";
    const raw = lsGet(LS_KEY);
    if (raw){ try { Object.assign(S, JSON.parse(raw)) } catch(e){} } else { Object.assign(S, buildExample()); saveLocal(); }
    try { AUD = JSON.parse(lsGet(LS_KEY + "-aud") || '{"itens":[]}'); } catch(e){}
    touch();
  }
  render();
}
async function aplicarSessao(sess){
  SESSION = sess || null;
  if (!SESSION){ ROLE = null; COLS.forEach(c => S[c] = {}); touch(); if (canal){ sb.removeChannel(canal); canal = null; } MODE = "db"; render(); return; }
  const md = SESSION.user.app_metadata || {};
  ROLE = md.role || null;
  userName = (SESSION.user.user_metadata || {}).nome || (SESSION.user.email || "").split("@")[0];
  canWrite = ROLE === "admin";
  MODE = "carregando"; render();
  await carregarTudo(); MODE = "db"; assinar();
  render();
  if (canWrite) setTimeout(() => compactarOrdem().catch(() => {}), 1200);
  if (canWrite) setTimeout(() => repararRepetidas().catch(() => {}).then(() => repararCorte15()).catch(() => {}), 1500);
  if ((SESSION.user.user_metadata || {}).trocarSenha) modalSenha(true);
}
async function carregarTudo(){
  for (const t of COLS.concat("config")){
    let from = 0, rows = [];
    for (;;){ const {data, error} = await sb.from(t).select("id,data").range(from, from + 999); if (error){ console.error(t, error); break; } rows = rows.concat(data); if (data.length < 1000) break; from += 1000; }
    if (t === "config"){ const g = rows.find(r => r.id === "geral"), pr = rows.find(r => r.id === "producao"), au = rows.find(r => r.id === "auditoria"); AUD = au && au.data ? au.data : {itens:[]}; S.config = Object.assign({meta:450, pecasSacola:49, pecasPacote:8}, g ? g.data : {}); PROD_TOKEN = pr && pr.data ? pr.data.token || null : null; }
    else { const o = {}; rows.forEach(r => o[r.id] = Object.assign({}, r.data)); S[t] = o; }
  }
  touch();
}
function assinar(){
  if (canal) return;
  canal = sb.channel("luot-producao");
  COLS.concat("config").forEach(t => canal.on("postgres_changes", {event:"*", schema:"public", table:t}, p => {
    if (p.eventType === "DELETE"){ if (t !== "config" && p.old && p.old.id) delete S[t][p.old.id]; }
    else if (t === "config"){ if (p.new.id === "auditoria"){ AUD = p.new.data || {itens:[]}; } else if (p.new.id === "producao") PROD_TOKEN = (p.new.data||{}).token || null; else if (p.new.id === "geral") S.config = Object.assign({meta:450, pecasSacola:49, pecasPacote:8}, p.new.data); }
    else { if (p.eventType === "INSERT" && (p.new.data || {}).origem === "costureira"){ if (t === "ocorrencias") avisoNovo(p.new.data); if (t === "inspecoes") avisoNovo({tipo:"Peça com defeito", costureira:p.new.data.costureira, obs:p.new.data.motivo, data:p.new.data.data}); } S[t][p.new.id] = Object.assign({}, p.new.data); }
    touch(); scheduleRender();
  }));
  canal.subscribe();
}
// login: "nome.sobrenome" vira o e-mail interno nome.sobrenome@exemplo.com.br (quem tiver e-mail de verdade também entra com ele)
const DOMINIO_LOGIN = "exemplo.com.br";
const emailDeLogin = u => { u = String(u || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, "."); return u.includes("@") ? u : u + "@" + DOMINIO_LOGIN; };
async function entrar(email, senha){ const {error} = await sb.auth.signInWithPassword({email:emailDeLogin(email), password:senha}); if (error) throw error; }
// obrigatorio: primeiro acesso com a senha provisória — a janela não fecha até trocar
function modalSenha(obrigatorio){
  obrigatorio = obrigatorio === true;
  $("#modal").innerHTML = `<div class="scrim" ${obrigatorio ? "" : 'data-close="1"'}><div class="modal" role="dialog" aria-modal="true" aria-labelledby="ms-t2"><h3 id="ms-t2">${obrigatorio ? "Bem-vinda! Crie sua senha" : "Trocar minha senha"}</h3>
    <p class="muted" style="margin:0 0 12px">${obrigatorio ? "Você entrou com a senha provisória. Para proteger o sistema, escolha agora uma senha só sua, com pelo menos 8 caracteres." : "Escolha uma senha só sua, com pelo menos 8 caracteres. Ela vale a partir de agora neste e nos outros aparelhos."}</p>
    <form id="f-senha" style="display:grid;gap:12px"><label class="fld"><span>Nova senha</span><input id="ns-1" type="password" minlength="8" autocomplete="new-password" required></label>
      <label class="fld"><span>Repita a nova senha</span><input id="ns-2" type="password" minlength="8" autocomplete="new-password" required></label><p id="ns-err" style="color:var(--bad);margin:0;font-size:12.5px" hidden></p>
      <div class="acts">${obrigatorio ? `<button type="button" class="btn" id="ns-sair">Sair</button>` : `<button type="button" class="btn" data-close="1">Cancelar</button>`}<button class="btn pri" id="ns-ok">Salvar nova senha</button></div></form></div></div>`;
  if (obrigatorio) $("#ns-sair").addEventListener("click", () => { closeModal(); sair(); });
  $("#f-senha").addEventListener("submit", async e => { e.preventDefault(); const a = $("#ns-1").value, b = $("#ns-2").value, er = $("#ns-err");
    if (a !== b){ er.hidden = false; er.textContent = "As duas senhas não são iguais."; return; }
    $("#ns-ok").disabled = true; const {error} = await sb.auth.updateUser({password:a, data:{trocarSenha:false}});
    if (error){ er.hidden = false; er.textContent = /same/i.test(error.message || "") ? "A nova senha precisa ser diferente da atual." : "Não foi possível trocar: " + error.message; $("#ns-ok").disabled = false; return; }
    closeModal(); auditarTxt("Trocou a própria senha"); toast("Senha trocada."); });
  bindClose();
}
async function sair(){ if (MODE === "db" || MODE === "carregando"){ await sb.auth.signOut(); location.hash = "inicio"; } }
function viewLogin(){
  return `<div class="login"><form class="lcard" id="f-glogin">${logo(true)}<h2>Bem-vinda!</h2><p>Acesse sua conta para continuar</p>
    <label class="fld"><span>Usuário</span><input id="gl-u" type="text" placeholder="nome.sobrenome" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required></label>
    <label class="fld"><span>Senha</span><span class="pw"><input id="gl-s" type="password" placeholder="Digite sua senha" autocomplete="current-password" required style="width:100%;border:1px solid var(--line-2);background:var(--surface);border-radius:10px;padding:9px 40px 9px 11px;font-size:14px"><button type="button" id="gl-eye" aria-label="Mostrar senha">${svg("eye")}</button></span></label>
    <p id="gl-err" style="color:var(--bad);margin:0;font-size:12.5px" hidden></p>
    <button class="btn pri big" id="gl-btn" style="padding:12px;font-size:15px;font-weight:600">Entrar</button>
    <p style="margin:4px 0 0">Sistema de Produção e Costura</p></form></div>`;
}
function bindLogin(){
  $("#gl-eye").addEventListener("click", () => { const i = $("#gl-s"); i.type = i.type === "password" ? "text" : "password"; });
  $("#f-glogin").addEventListener("submit", async e => { e.preventDefault(); const b = $("#gl-btn"); b.disabled = true; b.textContent = "Entrando…";
    try { await entrar($("#gl-u").value, $("#gl-s").value); }
    catch(err){ const er = $("#gl-err"); er.hidden = false; er.textContent = /invalid/i.test(err.message||"") ? "Usuário ou senha incorretos." : "Não foi possível entrar: " + (err.message||"erro"); b.disabled = false; b.textContent = "Entrar"; } });
}

/* ================= consultas ================= */
const MEMO = {};
function memo(k, fn){ const m = MEMO[k]; if (m && m.v === VER) return m.r; const r = fn(); MEMO[k] = {v:VER, r}; return r; }
const list = c => c === "sacolas" ? memo("sacolas", () => Object.entries(S.sacolas).map(([k,v]) => sacNorm(k, v))) : Object.entries(S[c]).map(([k,v]) => Object.assign({id:k}, v));

/* ---- sacolas e atividades ---- */
const ETAPAS_PADRAO = [{nome:"Fechar ombros"},{nome:"Pregar gola"},{nome:"Pregar mangas"},{nome:"Fechar laterais"},{nome:"Barra e acabamento", final:true}];
const etapasCfg = () => Array.isArray(S.config.etapas) && S.config.etapas.length ? S.config.etapas : ETAPAS_PADRAO;
const CAMPOS_LEGADO = ["status","costureira","inicio","fim","pausaMs","pausaInicio","pausaMotivo","feitas","hist"];
function atvsDe(raw){
  if (Array.isArray(raw.atividades)) return raw.atividades;
  return [{id:"a1", etapa:"Costura", ordem:1, final:true, status: !raw.status || raw.status === "fila" ? "livre" : raw.status, costureira:raw.costureira||null, inicio:raw.inicio||null, fim:raw.fim||null,
    pausaMs:raw.pausaMs||0, pausaInicio:raw.pausaInicio||null, pausaMotivo:raw.pausaMotivo||null, feitas:raw.feitas||0, hist:raw.hist||[]}];
}
// tipos de pedido: cadastrados pela gestão em Configurações → Tipos e produtos (S.config.tipos); os 4 abaixo são o ponto de partida
const TIPOS = ["VESTIDO","BLUSA","SHORT","OUTROS"], TIPO_NOME = {VESTIDO:"Vestido", BLUSA:"Blusa", SHORT:"Short", OUTROS:"Outros"};
const CORES_TIPO = ["#b0306b","#1d5fe0","#11804d","#6d4fd1","#d07a00","#0e7490","#9a3412","#475569","#be185d","#4d7c0f"];
const COR_BASE = {VESTIDO:"#b0306b", BLUSA:"#1d5fe0", SHORT:"#11804d", OUTROS:"#6d4fd1"};
function tiposCfg(){
  if (Array.isArray(S.config.tipos) && S.config.tipos.length) return S.config.tipos;
  return ["VESTIDO","BLUSA","SHORT","OUTROS"].map(id => ({id, nome:{VESTIDO:"Vestido", BLUSA:"Blusa", SHORT:"Short", OUTROS:"Outros"}[id], cor:COR_BASE[id], etapas:((S.config.etapasTipo || {})[id] || ETAPAS_TIPO[id])}));
}
const tipoPorId = id => tiposCfg().find(t => t.id === id) || null;
const corTipo = id => (tipoPorId(id) || {}).cor || COR_BASE[id] || "#475569";
// mantém TIPOS e TIPO_NOME (usados no sistema todo) iguais ao cadastro
function syncTipos(){ const ts = tiposCfg(); TIPOS.length = 0; ts.forEach(t => TIPOS.push(t.id)); Object.keys(TIPO_NOME).forEach(k => delete TIPO_NOME[k]); ["VESTIDO","BLUSA","SHORT","OUTROS"].forEach(k => TIPO_NOME[k] = {VESTIDO:"Vestido", BLUSA:"Blusa", SHORT:"Short", OUTROS:"Outros"}[k]); ts.forEach(t => TIPO_NOME[t.id] = (t.ref ? t.ref + " · " : "") + t.nome); }
const fin = l => l.map((n,i) => i === l.length - 1 ? {nome:n, final:true} : {nome:n});
const ETAPAS_TIPO = {
  VESTIDO: fin(["Fechar ombros","Pregar decote ou gola","Fechar laterais","Pregar zíper","Barra e acabamento"]),
  BLUSA:   fin(["Fechar ombros","Pregar gola","Pregar mangas","Fechar laterais","Barra e acabamento"]),
  SHORT:   fin(["Fechar gancho","Pregar bolsos","Fechar laterais","Pregar cós","Barra e acabamento"]),
  OUTROS:  fin(["Preparação","Montagem","Fechamento","Pregar aviamentos","Acabamento"])};
const etapasDoTipo = t => { const o = tipoPorId(t); if (o && Array.isArray(o.etapas) && o.etapas.length) return o.etapas; const c = (S.config.etapasTipo || {})[t]; return Array.isArray(c) && c.length ? c : ETAPAS_TIPO[t] || etapasCfg(); };
const tipoDe = nome => { const n = String(nome || "").toLowerCase(), ts = tiposCfg();
  const m = modelosCfg().find(x => x.nome.toLowerCase() === n || modeloLabel(x).toLowerCase() === n); if (m && tipoPorId(m.tipo)) return m.tipo;
  const porNome = ts.find(t => n.includes(String(t.nome).toLowerCase())); if (porNome) return porNome.id;
  const g = /vestido/.test(n) ? "VESTIDO" : /blusa|camis|cropped|regata|top\b/.test(n) ? "BLUSA" : /short|bermuda/.test(n) ? "SHORT" : "OUTROS";
  return tipoPorId(g) ? g : (ts.find(t => t.id === "OUTROS") || ts[ts.length - 1] || {id:"OUTROS"}).id; };
const tipoPill = id => id ? `<span class="pill" style="background:${corTipo(id)}1f;color:${corTipo(id)}">${esc(TIPO_NOME[id] || id)}</span>` : "";
const modelosCfg = () => Array.isArray(S.config.modelos) ? S.config.modelos : [];
const modeloLabel = m => (m.ref ? m.ref + " · " : "") + m.nome;
// divide a sacola em pacotes do mesmo tamanho; sobra pequena (até meio pacote) vai para o último pacote (49 em pacotes de 8 → 8,8,8,8,8,9),
// sobra maior vira um pacote menor no fim (30 em pacotes de 8 → 8,8,8,6)
function dividirPacotes(total, porPacote){
  const pp = Math.max(1, porPacote || 8); total = Math.max(1, total | 0);
  const n = Math.max(1, Math.floor(total / pp)), out = Array(n).fill(Math.min(pp, total)), sobra = total - n * Math.min(pp, total);
  if (sobra > 0){ if (sobra <= pp / 2) out[n - 1] += sobra; else out.push(sobra); }
  return out;
}
/* ---------- Jeitos de dividir os pacotes (configurados pela gestão) ----------
   modo "auto": pacotes de N peças (sobra pequena vai no último) · "qtd": N pacotes iguais por sacola · "lista": quantidades na ordem (ex.: 12,10,15) */
const DIV_PADRAO = () => ({id:"padrao", nome:"Padrão", modo:"auto", porPacote:S.config.pecasPacote || 8, fixa:true});
const divisoesCfg = () => [DIV_PADRAO()].concat(Array.isArray(S.config.divisoes) ? S.config.divisoes : []);
const divPorId = id => divisoesCfg().find(d => d.id === id) || DIV_PADRAO();
const divPadraoId = () => divisoesCfg().some(d => d.id === S.config.divisaoPadrao) ? S.config.divisaoPadrao : "padrao";
const repartir = (n, k) => { k = Math.max(1, Math.min(n, k | 0 || 1)); const b = Math.floor(n / k), r = n % k; return Array.from({length:k}, (_, i) => b + (i < r ? 1 : 0)); };
function pacotesDe(qtd, d){
  qtd = Math.max(0, qtd | 0); if (!qtd) return []; d = d || DIV_PADRAO();
  if (d.modo === "qtd") return repartir(qtd, d.nPacotes);
  if (d.modo === "lista"){ const l = (d.lista || []).map(x => x | 0).filter(x => x > 0); if (!l.length) return dividirPacotes(qtd, 8);
    const out = []; for (let r = qtd, i = 0; r > 0; i++){ const v = Math.min(r, l[i % l.length]); out.push(v); r -= v; } return out; }
  return dividirPacotes(qtd, d.porPacote || S.config.pecasPacote || 8);
}
// plano = lista de sacolas, cada uma com a lista de pacotes (ex.: [[12,10,15,12],[12,10,15,12]])
function planoDivisao(total, porSacola, d){ const ps = Math.max(1, porSacola || S.config.pecasSacola || 49), out = []; for (let r = total; r > 0; r -= ps) out.push(pacotesDe(Math.min(ps, r), d)); return out; }
const descDiv = d => d.modo === "qtd" ? `${d.nPacotes} ${d.nPacotes === 1 ? "pacote" : "pacotes iguais"} por sacola` : d.modo === "lista" ? `pacotes de ${(d.lista || []).join(", ")} peças, nessa ordem` : `pacotes de ${d.porPacote} peças`;
const somaPlano = pl => pl.reduce((a, sc) => a + sc.reduce((x, v) => x + v, 0), 0);
const numSacola = s => { const m = String(s.grupo || s.codigo || "").match(/(\d+)/); return m ? +m[1] : 0; };
// cada pedido começa no SC1 e segue SC2, SC3… (também quando o pedido tem várias cores/peças); nomes mudados à mão não atrapalham
const gruposDoPedido = pid => new Set(list("sacolas").filter(s => s.pedidoId === pid).map(s => String(s.grupo || s.codigo || "").toLowerCase()));
const proxSacola = pid => { const us = gruposDoPedido(pid); let n = Math.max(0, ...[...us].map(g => { const m = g.match(/^sc(\d+)$/); return m ? +m[1] : 0; })) + 1; while (us.has("sc" + n)) n++; return n; };
const grupoDe = s => s.grupo || s.codigo;
function novasAtividades(tipo, etapas){
  const et = Array.isArray(etapas) && etapas.length ? etapas : tipo ? etapasDoTipo(tipo) : etapasCfg(), temBase = et.some(e => !e.final);
  return et.map((e,i) => Object.assign({id:"a" + (i+1), etapa:e.nome, ordem:i+1, final:!!e.final, status:"livre", costureira:null, inicio:null, fim:null, pausaMs:0, pausaInicio:null, pausaMotivo:null, feitas:0, hist:[]}, e.externa && !e.final ? {externa:true} : {}));
}
// cada registro de "sacolas" é um PACOTE (unidade de trabalho); "grupo" é a sacola física (SC12) a que ele pertence
// x: {tipo, grupo, pacote, item, modelo, cor, etapas} — item/modelo/cor/etapas vêm da peça do pedido (um pedido pode ter várias peças)
const novaSacola = (pid, codigo, pecas, x) => { x = x || {}; return Object.assign({codigo, pedidoId:pid, pecas, v:1, atividades:novasAtividades(x.tipo, x.etapas)}, x.grupo ? {grupo:x.grupo, pacote:x.pacote} : {},
  x.item ? {item:x.item} : {}, x.tipo ? {tipo:x.tipo} : {}, x.modelo ? {modelo:x.modelo} : {}, x.cor != null && x.cor !== "" ? {cor:x.cor} : {}); };
const etapasTexto = (l, tipo) => { const base = tipo ? etapasDoTipo(tipo) : [], ext = new Set(base.filter(e => e.externa && !e.final).map(e => e.nome.toLowerCase()));
  return fin(String(l || "").split("\n").map(x => x.trim()).filter(Boolean).slice(0, 60)).map(e => !e.final && ext.has(e.nome.toLowerCase()) ? Object.assign(e, {externa:true}) : e); };
const itensDe = p => Array.isArray(p.itens) && p.itens.length ? p.itens : [{id:null, modelo:p.modelo || p.produto, tipo:p.tipo || tipoDe(p.produto), cor:p.cor || "", pecas:p.pecas}];
const comCor = (m, c) => { m = m || ""; return c && !m.toLowerCase().includes(String(c).toLowerCase()) ? (m ? m + " · " : "") + c : m; };
const itemLabel = i => comCor(i.modelo, i.cor);
/* nome curto do pedido: modelos sem repetir; com muitos, "primeiro + N outros" */
const resumoItens = is => { const ls = [...new Set(is.map(itemLabel).filter(Boolean))]; return ls.length <= 2 ? ls.join(" + ") : ls[0] + ` + ${ls.length - 1} outros`; };
const prodCurto = p => (Array.isArray(p.itens) && p.itens.length ? resumoItens(p.itens) : "") || p.produto || "";
// extra.plano (opcional): divisão feita à mão no pedido; senão usa extra.divisao, o porPacote informado ou a divisão padrão
async function criarSacolas(pid, total, porSacola, porPacote, tipo, extra){
  extra = Object.assign({}, extra || {}); const plano0 = extra.plano, div = extra.divisao; delete extra.plano; delete extra.divisao;
  const plano = Array.isArray(plano0) && plano0.length ? plano0 : planoDivisao(total, porSacola, div ? divPorId(div) : porPacote ? {modo:"auto", porPacote} : divPorId(divPadraoId()));
  let nS = 0;
  for (const pacs of plano){ if (!pacs.length) continue; const g = "SC" + proxSacola(pid);
    for (let k = 0; k < pacs.length; k++) await put("sacolas", uid(), novaSacola(pid, `${g}-P${k + 1}`, pacs[k], Object.assign({tipo, grupo:g, pacote:k + 1}, extra)));
    nS++; }
  return nS;
}
function sacNorm(id, raw){
  // o acabamento não espera mais as outras etapas: "aguardando" antigo aparece como livre
  const atv = atvsDe(raw).map(a => a.status === "aguardando" ? Object.assign({}, a, {status:"livre"}) : a).sort((a,b) => (a.ordem||0) - (b.ordem||0));
  const fin = atv.filter(a => a.final).slice(-1)[0] || atv[atv.length-1] || {};
  const andam = atv.filter(a => a.status === "andamento"), paus = atv.filter(a => a.status === "pausada"), conc = atv.filter(a => a.status === "concluida");
  const status = atv.length && conc.length === atv.length ? "concluida" : andam.length ? "andamento" : paus.length ? "pausada" : "fila";
  const inis = atv.map(a => a.inicio).filter(Boolean), cur = andam[0] || paus[0] || null;
  const hist = []; atv.forEach(a => (a.hist||[]).forEach(h => hist.push(Object.assign({etapa:a.etapa}, h)))); hist.sort((x,y) => x.t - y.t);
  const pecas = raw.pecas || 0, ops = atv.length * pecas, feitosOps = atv.reduce((x,a) => x + Math.min(a.feitas||0, pecas), 0);
  return Object.assign({}, raw, {id, atividades:atv, status, parcial: status === "fila" && conc.length > 0, nConc:conc.length, nAtv:atv.length,
    inicio: inis.length ? Math.min(...inis) : null, fim: status === "concluida" ? Math.max(...atv.map(a => a.fim||0)) : null, feitas: fin.feitas || 0,
    costureira: cur ? cur.costureira : null, costureiras:[...new Set(atv.filter(a => a.status === "andamento" || a.status === "pausada").map(a => a.costureira).filter(Boolean))],
    pausaMotivo: !andam.length && paus[0] ? paus[0].pausaMotivo : null, pausaInicio: !andam.length && paus[0] ? paus[0].pausaInicio : null,
    hist, ops, feitosOps, prog: ops ? feitosOps/ops : 0, etapaAtual: cur ? cur.etapa : null, finalCost: fin.costureira || null});
}
function atvList(){
  return memo("atv", () => { const out = []; list("sacolas").forEach(s => { const fin = s.atividades.filter(a => a.final).slice(-1)[0] || s.atividades[s.atividades.length-1];
    s.atividades.forEach(a => out.push(Object.assign({}, a, {aid:a.id, id:s.id + ":" + a.id, sid:s.id, sac:s, codigo:s.codigo, pedidoId:s.pedidoId, pecas:s.pecas, ultima: a === fin}))); }); return out; });
}
async function mudarSacola(sid, fn){
  const raw = S.sacolas[sid]; if (!raw) return false;
  const base = JSON.parse(JSON.stringify(raw));
  if (!Array.isArray(base.atividades)){ base.atividades = atvsDe(raw); CAMPOS_LEGADO.forEach(k => delete base[k]); }
  const next = fn(base) || base; next.v = (raw.v || 0) + 1;
  if (MODE !== "db"){ S.sacolas[sid] = next; touch(); saveLocal(); render(); return true; }
  let q = sb.from("sacolas").update({data:next}).eq("id", sid);
  q = raw.v == null ? q.is("data->>v", null) : q.eq("data->>v", String(raw.v));
  const {data, error} = await q.select("id");
  if (error){ fail(error); return false; }
  if (!data || !data.length){
    toast("Essa sacola acabou de ser alterada na produção. Confira e tente de novo.");
    const r = await sb.from("sacolas").select("id,data").eq("id", sid).maybeSingle(); if (r.data){ S.sacolas[sid] = r.data.data; touch(); render(); }
    return false;
  }
  S.sacolas[sid] = next; touch(); render(); return true;
}
function liberarAtividade(sid, aid){
  return mudarSacola(sid, raw => { const a = raw.atividades.find(x => x.id === aid); if (a) Object.assign(a, {status:"livre", costureira:null, inicio:null, fim:null, pausaMs:0, pausaInicio:null, pausaMotivo:null, feitas:0, hist:[]});
    const temBase = raw.atividades.some(x => !x.final), baseOk = raw.atividades.filter(x => !x.final).every(x => x.status === "concluida");
    raw.atividades.forEach(x => { if (x.status === "aguardando") x.status = "livre"; }); delete raw.fechada; delete raw.fechadaEm; return raw; });
}
const costList = () => list("costureiras").sort((a,b) => a.nome.localeCompare(b.nome));
const ativas = () => costList().filter(c => c.ativa !== false);
const cName = id => (S.costureiras[id] || {}).nome || "—";
const first = id => cName(id).split(" ")[0];
const cliName = id => (S.clientes[id] || {}).nome || "—";
const pedOf = s => S.pedidos[s.pedidoId] || {};
const cliOfSac = s => cliName(pedOf(s).clienteId);
const sacsDoPedido = pid => list("sacolas").filter(s => s.pedidoId === pid).sort((a,b) => a.codigo.localeCompare(b.codigo, "pt-BR", {numeric:true}));
const hasData = () => Object.keys(S.pedidos).length + Object.keys(S.costureiras).length > 0;
const hoje0 = () => { const d = new Date(); d.setHours(0,0,0,0); return d.getTime(); };

/* pausas da fábrica programadas pela gestão (ex.: almoço 12:00–13:30): o tempo nelas não conta, sem ninguém precisar tocar em nada */
function janelasPausa(ini, fim, PZ){
  const out = []; if (!PZ || !PZ.length || !ini || fim <= ini) return out;
  const d0 = new Date(ini); d0.setHours(0, 0, 0, 0);
  for (let d = d0.getTime(); d < fim; d += 86400000){ const dd = new Date(d);
    PZ.forEach(p => { const [h1, m1] = String(p.de || "").split(":").map(Number), [h2, m2] = String(p.ate || "").split(":").map(Number); if (isNaN(h1) || isNaN(h2)) return;
      const a = new Date(dd); a.setHours(h1, m1 || 0, 0, 0); const b = new Date(dd); b.setHours(h2, m2 || 0, 0, 0);
      const i = Math.max(a.getTime(), ini), f = Math.min(b.getTime(), fim); if (f > i) out.push([i, f]); }); }
  return out;
}
function pausaAgora(PZ, t){ t = t || Date.now();
  for (const p of (PZ || [])){ const [h1, m1] = String(p.de || "").split(":").map(Number), [h2, m2] = String(p.ate || "").split(":").map(Number); if (isNaN(h1) || isNaN(h2)) continue;
    const a = new Date(t); a.setHours(h1, m1 || 0, 0, 0); const b = new Date(t); b.setHours(h2, m2 || 0, 0, 0);
    if (t >= a.getTime() && t < b.getTime()) return {ate:b.getTime(), nome:p.nome || "Pausa"}; }
  return null; }
function msTrabalho(a, end, PZ){
  if (!a.inicio) return 0;
  const manMs = (a.pausaMs || 0) + (a.status === "pausada" && a.pausaInicio ? Math.max(0, end - a.pausaInicio) : 0);
  const man = []; let pi = null; (a.hist || []).forEach(h => { if (h.tipo === "pausa") pi = h.t; else if ((h.tipo === "retomada" || h.tipo === "conclusao") && pi != null){ man.push([pi, h.t]); pi = null; } });
  if (a.status === "pausada" && a.pausaInicio) man.push([a.pausaInicio, end]); else if (pi != null) man.push([pi, end]);
  let sched = 0; janelasPausa(a.inicio, end, PZ).forEach(([i, f]) => { let len = f - i; man.forEach(([mi, mf]) => { len -= Math.max(0, Math.min(f, mf) - Math.max(i, mi)); }); sched += Math.max(0, len); });
  return Math.max(0, end - a.inicio - manMs - sched);
}
const PZ = () => Array.isArray(S.config.pausasFab) ? S.config.pausasFab : [];
function prodMs(s, at){ if (s && s.atividades) return s.atividades.reduce((x,a) => x + prodMs(a, at), 0); if (!s.inicio) return 0; return msTrabalho(s, s.fim || at || now(), PZ()); }
function pausaTot(s){ if (s && s.atividades) return s.atividades.reduce((x,a) => x + pausaTot(a), 0); let p = s.pausaMs || 0; if (s.status === "pausada" && s.pausaInicio) p += now() - s.pausaInicio; return p; }
function pedProg(pid){ const ss = sacsDoPedido(pid); const tot = ss.reduce((a,s) => a + s.ops, 0); return tot ? ss.reduce((a,s) => a + s.feitosOps, 0) / tot : 0; }
const pedConcluido = pid => { const ss = sacsDoPedido(pid); return ss.length > 0 && ss.every(s => s.status === "concluida"); };
const pedFim = pid => Math.max(0, ...sacsDoPedido(pid).map(s => s.fim || 0));
function diasAte(d){ const a = new Date(); a.setHours(0,0,0,0); return Math.round((new Date(d + "T00:00:00") - a) / DAY); }
function pedSit(p){
  if (pedConcluido(p.id)) return ["acc","Concluído"];
  const d = diasAte(p.entrega);
  if (d < 0) return ["bad", `Atrasado ${-d} ${-d===1?"dia":"dias"}`, "alert"];
  if (d <= 2) return ["warn", d === 0 ? "Vence hoje" : `Vence em ${d} ${d===1?"dia":"dias"}`];
  return ["ok","No prazo"];
}
function sacSit(s){
  const p = pedOf(s), late = p.entrega && diasAte(p.entrega) < 0;
  if (s.status === "concluida") return ["acc","Concluída"];
  if (late) return ["bad","Atrasada"];
  if (s.status === "andamento") return ["ok","Em andamento"];
  if (s.status === "pausada") return ["warn","Pausada"];
  if (s.parcial) return ["ok","Em produção"];
  return ["idle","Na fila"];
}
function ativaDe(cid){ return atvList().find(a => a.costureira === cid && a.status === "andamento") || null; }
function pausadaDe(cid){ return atvList().filter(a => a.costureira === cid && a.status === "pausada").sort((a,b) => b.pausaInicio - a.pausaInicio)[0] || null; }
function estadoCost(cid){ const a = ativaDe(cid); if (a) return ["andamento", a]; const p = pausadaDe(cid); if (p) return ["pausada", p]; return ["aguardando", null]; }
function ultimaConcl(cid){ return atvList().filter(a => a.costureira === cid && a.fim).sort((a,b) => b.fim - a.fim)[0] || null; }
// peça PRONTA = pacote com todas as etapas concluídas, no dia e hora em que a última etapa terminou (o mesmo "Concluído em" do pacote).
// As costureiras podem fazer as etapas fora de ordem, então o acabamento sozinho não diz que o pacote está pronto.
function eventos(){ return memo("ev", () => { const ev = []; atvList().forEach(a => (a.hist||[]).forEach(h => ev.push(Object.assign({sac:a.sac, atv:a, etapa:a.etapa, ultima:a.ultima}, h))));
  list("sacolas").forEach(s => { if (s.status === "concluida" && s.fim) ev.push({tipo:"pronto", t:s.fim, n:s.pecas || 0, sac:s, atv:{}, etapa:"", c:null}); }); return ev; }); }
// peças prontas = peças registradas na última atividade da sacola; com "todas", conta as peças de cada atividade (produção da costureira)
const pecasEntre = (a, b, f, todas) => eventos().filter(e => (todas ? e.tipo === "pecas" : e.tipo === "pronto") && e.t >= a && e.t < b && (!f || f(e))).reduce((x,e) => x + e.n, 0);
function alertas(){
  const a = [];
  list("pedidos").filter(p => !pedConcluido(p.id)).forEach(p => { const d = diasAte(p.entrega);
    if (d < 0) a.push({k:"bad", ic:"alert", t:`Pedido #${p.numero} atrasado`, s:`${cliName(p.clienteId)} · entrega era ${dBR(p.entrega)}`, go:"#cronograma", ped:p.id});
    else if (d <= 2) a.push({k:"warn", ic:"cal", t:`Pedido #${p.numero} vence ${d===0?"hoje":d===1?"amanhã":"em "+d+" dias"}`, s:`${cliName(p.clienteId)} · ${Math.round(pedProg(p.id)*100)}% produzido`, go:"#cronograma", ped:p.id}); });
  list("ocorrencias").filter(o => o.origem === "costureira" && !o.resolvidaEm && o.data >= now() - 2*DAY).sort((x,y) => y.data - x.data).forEach(o =>
    a.push({k: o.tipo === "Máquina parada" || o.tipo === "Defeito na peça" ? "bad" : "warn", ic:"alert", t:`${o.tipo}: ${cName(o.costureira)}`, s:`${o.sacola ? o.sacola + " · " : ""}${o.obs || "Aviso pelo app"} · ${hm(o.data)}`, go:"#rel-ocorrencias"}));
  list("inspecoes").filter(i => i.resultado === "reprovada" && i.data >= now() - 3*DAY).forEach(i => a.push({k:"bad", ic:"shield", t:`Qualidade: ${i.sacolaId && S.sacolas[i.sacolaId] ? S.sacolas[i.sacolaId].codigo : "Pedido #" + (S.pedidos[i.pedidoId]||{}).numero} reprovada`, s:i.motivo || "Ver inspeção", go:"#qualidade", insp:i.id}));
  if (canWrite && hasData() && MODE !== "local" && (!S.config.ultimoBackup || now() - S.config.ultimoBackup > 7*DAY)) a.push({k:"warn", ic:"down", t:"Fazer a cópia de segurança", s:S.config.ultimoBackup ? `A última foi em ${dBR(dayKey(S.config.ultimoBackup))}. Recomendado uma vez por semana.` : "Ainda não foi feita nenhuma cópia.", go:"#config"});
  Object.entries(previsoes()).filter(([, pv]) => pv.risco).forEach(([pid, pv]) => { const p = S.pedidos[pid]; if (p && p.entrega >= dayKey(now())) a.push({k:"warn", ic:"clock", t:`Pedido #${p.numero} pode atrasar`, s:`Previsão ${dBR(pv.prev)} · entrega ${dBR(p.entrega)} · ${cliName(p.clienteId)}`, go:"#cronograma"}); });
  return a;
}
const cmpNum = (a, b) => String(a ?? "").localeCompare(String(b ?? ""), "pt-BR", {numeric:true});
const nextNum = (col, f, base) => Math.max(base, ...list(col).map(x => parseInt(String(x[f]).replace(/\D/g,""))||0)) + 1;

/* ---- histórico ---- */
function addHist(s, tipo, extra){ const h = (s.hist || []).slice(-149); h.push(Object.assign({t:now(), tipo, c:s.costureira||null}, extra||{})); return h; }

/* ================= exemplo ================= */
function buildExample(){
  const o = {config:{meta:450, pecasSacola:49, pecasPacote:8, modelos:[{id:uid(), ref:"2045", nome:"Vestido alça", tipo:"VESTIDO"},{id:uid(), ref:"1180", nome:"Blusa manga curta", tipo:"BLUSA"},{id:uid(), ref:"3302", nome:"Short jeans", tipo:"SHORT"},{id:uid(), ref:"2090", nome:"Vestido longo", tipo:"VESTIDO"},{id:uid(), ref:"5010", nome:"Macacão", tipo:"OUTROS"}], empresa:{nome:"Confecção Modelo", doc:"", telefone:"(49) 90000-0001", email:"", cidade:"Joaçaba - SC"}}}; COLS.forEach(c => o[c] = {});
  const T = now(), d0 = new Date(); d0.setHours(7,30,0,0);
  const dk = off => dayKey(T + off*DAY);
  const CL = [["Loja Aurora","Paula Mendes","(49) 90000-0002","Joaçaba"],["Confecções ABC","Roberto Lima","(49) 90000-0003","Herval d'Oeste"],["Moda & Cia","Fernanda Rocha","(49) 90000-0004","Joaçaba"],["Style Modas","Carlos Prado","(49) 90000-0005","Videira"],["Bella Moda","Simone Klein","(49) 90000-0006","Capinzal"],["Vitória Confecções","Marta Souza","(49) 90000-0007","Luzerna"]];
  const cli = CL.map(([n,c,t,ci]) => { const id = uid(); o.clientes[id] = {nome:n, contato:c, telefone:t, cidade:ci, criado:T-90*DAY}; return id; });
  const CS = ["Maria Silva","Ana Costa","Juliana Alves","Carla Souza","Patrícia Rocha","Fernanda Lima","Luana Martins","Renata Dias","Beatriz Santos"];
  const cs = CS.map(n => { const id = uid(); o.costureiras[id] = {nome:n, ativa:true}; return id; });
  const PRODS = [["Vestido alça","Azul","VESTIDO"],["Blusa manga curta","Branca","BLUSA"],["Short jeans","Claro","SHORT"],["Vestido longo","Preta","VESTIDO"],["Macacão","Floral","OUTROS"]];
  let sacN = 1, pedN = 1005;
  const RIT = [1.4, 2.2, 2.6, 1.8, 1.6];
  const mkPac = (pid, tipo, g, k, pecas) => { const id = uid(); o.sacolas[id] = {codigo:`SC${g}-P${k}`, grupo:"SC" + g, pacote:k, pedidoId:pid, pecas, v:1,
    atividades: ETAPAS_TIPO[tipo].map((e,i) => ({id:"a" + (i+1), etapa:e.nome, ordem:i+1, final:!!e.final, status:"livre", costureira:null, inicio:null, fim:null, pausaMs:0, pausaInicio:null, pausaMotivo:null, feitas:0, hist:[]}))}; return id; };
  const mkSacola = (pid, tipo, total) => { const g = sacN++; return dividirPacotes(total, 8).map((pc, k) => mkPac(pid, tipo, g, k + 1, pc)); };
  // simula um turno: cada costureira pega a próxima atividade livre; a última etapa só começa depois das outras
  function simular(sids, ini, ate, vivo){
    const cur = cs.map((c,i) => ini + i*3*60000), parado = cs.map(() => false);
    outer: for (const sid of sids){ const sc = o.sacolas[sid];
      for (let j = 0; j < sc.atividades.length; j++){ const a = sc.atividades[j]; if (a.status === "concluida") continue;
        let c = -1; cur.forEach((t,i) => { if (!parado[i] && (c < 0 || t < cur[c])) c = i; }); if (c < 0) break outer;
        let start = cur[c];
        if (a.final){ const outras = sc.atividades.filter(x => !x.final); if (outras.some(x => x.status !== "concluida")) continue; start = Math.max(start, ...outras.map(x => x.fim)); }
        if (start >= ate){ parado[c] = true; j--; continue; }
        const dur = sc.pecas * RIT[j] * (0.85 + Math.random()*.3) * 60000, pz = Math.random() < .35 ? (4 + Math.random()*10) * 60000 : 0, end = start + dur + pz, cid = cs[c];
        if (vivo && c === 5 && end > ate - 11*60000){ parado[c] = true; j--; continue; }
        if (end <= ate){
          Object.assign(a, {status:"concluida", costureira:cid, inicio:start, fim:end, pausaMs:pz, feitas:sc.pecas, hist:[{t:start,tipo:"inicio",c:cid},{t:start+(end-start)*.5,tipo:"pecas",c:cid,n:Math.round(sc.pecas/2),de:Math.round(sc.pecas/2)},{t:end-60000,tipo:"pecas",c:cid,n:sc.pecas-Math.round(sc.pecas/2),de:sc.pecas},{t:end,tipo:"conclusao",c:cid,n:sc.pecas}]});
          cur[c] = end + 2*60000;
        } else {
          const feitas = Math.max(0, Math.min(sc.pecas - 1, Math.floor(sc.pecas * (ate - start) / (end - start))));
          const pausa = c === 1 ? ["Almoço", 18] : c === 7 ? ["Descanso", 4] : null; if (pausa) pausa[1] = Math.min(pausa[1], Math.max(1, Math.floor((ate - start)/60000) - 1));
          const h = [{t:start,tipo:"inicio",c:cid}]; if (feitas) h.push({t:Math.min(ate - 3*60000, start + (ate-start)*.8), tipo:"pecas", c:cid, n:feitas, de:feitas});
          if (pausa) h.push({t:ate - pausa[1]*60000, tipo:"pausa", c:cid, m:pausa[0]});
          Object.assign(a, {status: pausa ? "pausada" : "andamento", costureira:cid, inicio:start, pausaMs:0, pausaInicio: pausa ? ate - pausa[1]*60000 : null, pausaMotivo: pausa ? pausa[0] : null, feitas, hist:h});
          parado[c] = true;
        }
      }
    }
    if (!vivo) Object.values(o.sacolas).forEach(sc => sc.atividades.forEach(a => { if (a.status !== "concluida") Object.assign(a, {status:"livre", costureira:null, inicio:null, fim:null, pausaMs:0, pausaInicio:null, pausaMotivo:null, feitas:0, hist:[]}); }));
  }
  const fecharFinais = () => Object.values(o.sacolas).forEach(sc => { const outras = sc.atividades.filter(x => !x.final), ok = outras.every(x => x.status === "concluida");
    sc.atividades.forEach(x => { if (x.status === "aguardando") x.status = "livre"; }); if (sc.atividades.every(x => x.status === "concluida")){ sc.fechada = true; sc.fechadaEm = Math.max(...sc.atividades.map(x => x.fim || 0)); } });
  // dias anteriores: pedidos concluídos (base de relatórios e painel)
  for (let off = -12; off <= -2; off++){
    const dia = new Date(T + off*DAY); if (dia.getDay() === 0) continue;
    const pid = uid(), [mn, cor, tp] = PRODS[pedN % PRODS.length]; o.pedidos[pid] = {numero:pedN++, clienteId:cli[pedN % cli.length], produto:mn + " · " + cor, modelo:mn, cor, tipo:tp, pecas:0, entrega:dk(off+1), criado:T+(off-4)*DAY};
    const ids = []; for (let k = 0; k < 7; k++) ids.push(...mkSacola(pid, tp, 48));
    const d = new Date(T + off*DAY); d.setHours(7,30,0,0); simular(ids, d.getTime(), d.getTime() + 10*3600000, false);
    ids.forEach(id => { const sc = o.sacolas[id]; if (sc.atividades.some(a => a.status !== "concluida")) delete o.sacolas[id]; });
    o.pedidos[pid].pecas = Object.values(o.sacolas).filter(sc => sc.pedidoId === pid).reduce((a, sc) => a + sc.pecas, 0);
  }
  // pedidos em andamento (igual ao design)
  const AT = [[1018,1,"Vestido alça","Vermelha","VESTIDO",-5,3],[1015,3,"Blusa manga curta","Branca","BLUSA",2,3],[1021,2,"Short jeans","Claro","SHORT",6,3],[1023,0,"Vestido longo","Preta","VESTIDO",8,3],[1020,4,"Macacão","Floral","OUTROS",10,4]];
  const filas = {};
  AT.forEach(([num,ci,mn,cor,tp,off,nS]) => { const pid = uid(); o.pedidos[pid] = {numero:num, clienteId:cli[ci], produto:mn + " · " + cor, modelo:mn, cor, tipo:tp, pecas:nS*49, entrega:dk(off), criado:T-(num===1018?14:6)*DAY};
    filas[num] = []; for (let k = 0; k < nS; k++) filas[num].push(...mkSacola(pid, tp, 49)); });
  const reservada = filas[1018].pop();
  const ordem = []; const ciclo = [1018,1018,1015,1021,1023,1020];
  while (ciclo.some(n => filas[n].length)) ciclo.forEach(n => { if (filas[n].length) ordem.push(filas[n].shift()); });
  const ontem = new Date(T - DAY); if (ontem.getDay() === 0) ontem.setDate(ontem.getDate() - 1); ontem.setHours(7,30,0,0);
  simular(ordem, ontem.getTime(), ontem.getTime() + 10*3600000, false);
  simular(ordem, T - 4.5*3600000, T, true);
  fecharFinais();
  void reservada;
  // qualidade
  const ITENS = ["Costura e acabamento","Medidas e especificações","Quantidade de peças","Identificação de defeitos","Retrabalho"];
  const sacsConc = Object.entries(o.sacolas).filter(([,s]) => s.atividades.every(a => a.status === "concluida")).slice(-6);
  const mkInsp = (sid, ok, motivo, horas) => { const s = o.sacolas[sid]; o.inspecoes[uid()] = {pedidoId:s.pedidoId, sacolaId:sid, data:T - horas*3600000, itens:ITENS.map((it,i) => ({item:it, status: ok ? "aprovado" : (i===3 ? "reprovado" : i===4 ? "andamento" : "aprovado"), obs: !ok && i===3 ? motivo : ""})), resultado: ok ? "aprovada" : "reprovada", motivo, fotos:[]}; };
  mkInsp(sacsConc[0][0], true, "", 30); mkInsp(sacsConc[1][0], true, "", 6); mkInsp(sacsConc[2][0], false, "Costura desalinhada", 2.4);
  // ocorrências
  [[3,"Falta",-4,0,"Atestado médico"],[1,"Hora extra",-2,2,"Entrega do pedido #1018"],[6,"Atraso",-1,0.5,"Ônibus atrasou"],[7,"Problema na máquina",0,0,"Máquina 4 pulando ponto"]].forEach(([ci,tipo,off,h,obs]) => o.ocorrencias[uid()] = {costureira:cs[ci], tipo, data:T + off*DAY - 2*3600000, horas:h, obs, origem: tipo==="Problema na máquina" ? "costureira" : "gestao"});
  // financeiro
  const FP = [["Compra de tecido Oxford","Têxtil Sul","Matéria-prima",1250,-1,true],["Linhas e aviamentos","Aviamentos Joaçaba","Matéria-prima",380,3,false],["Energia elétrica","Celesc","Energia",980,-2,true],["Manutenção máquina 4","Costura Tec","Manutenção",350,1,false],["Aluguel do galpão","Imobiliária Centro","Aluguel",2800,5,false],["Folha de pagamento","Equipe","Folha de pagamento",14800,9,false],["Simples Nacional","Receita Federal","Impostos",1430,-3,false]];
  FP.forEach(([d,pt,c,v,off,pg]) => o.lancamentos[uid()] = {tipo:"pagar", descricao:d, parte:pt, categoria:c, valor:v, vencimento:dk(off), pago:pg, pagoEm: pg ? T + (off-1)*DAY : null, criado:T-20*DAY});
  const FR = [["Pedido #1020",4,2800,-1,true],["Pedido #1015",3,3600,2,false],["Pedido #1018",1,4200,-4,false],["Pedido #1021",2,4500,6,false],["Pedido #1009",0,2450,-6,true],["Pedido #1023",0,5040,12,false]];
  FR.forEach(([d,ci,v,off,pg]) => o.lancamentos[uid()] = {tipo:"receber", descricao:d, parte:CL[ci][0], categoria:"Venda de pedido", valor:v, vencimento:dk(off), pago:pg, pagoEm: pg ? T + (off)*DAY : null, criado:T-20*DAY});
  // produção liberada: hoje 1018 e 1015 (nessa ordem); ontem também 1021
  [[1018,1],[1015,2]].forEach(([n,ord]) => { const e = Object.values(o.pedidos).find(p => p.numero === n); if (e){ e.liberadoDia = dk(0); e.ordemDia = ord; } });
  { const e = Object.values(o.pedidos).find(p => p.numero === 1021); if (e){ e.liberadoDia = dk(-1); e.ordemDia = 3; } }
  // orçamentos
  const PR = {"Camiseta básica":18.5, "Calça jeans":42, "Vestido midi":55, "Blusa manga curta":21, "Bermuda sarja":34, "Saia midi":38, "Jaqueta jeans":68};
  const it = (p, q, d) => ({produto:p, descricao:d || "", qtd:q, valor:PR[p]});
  const pedPorNum = n => (Object.entries(o.pedidos).find(([,p]) => p.numero === n) || [])[0] || null;
  [[118,1,[it("Calça jeans",156,"Jeans 12oz, lavagem média")],"aprovado",-16,[1018]],[121,2,[it("Blusa manga curta",144,"Viscose estampada")],"aprovado",-8,[1021]],
   [124,4,[it("Bermuda sarja",120),it("Saia midi",60,"Sarja com elastano")],"enviado",-3,null],[125,0,[it("Camiseta básica",300,"Malha 30.1, gola careca"),it("Camiseta básica",100,"Malha 30.1, gola V")],"enviado",-12,null],
   [126,5,[it("Jaqueta jeans",80)],"rascunho",0,null],[122,3,[it("Vestido midi",90)],"recusado",-10,null]].forEach(([num,ci,itens,st,off,peds]) => {
    const cri = T + off*DAY, id = uid();
    o.orcamentos[id] = {numero:num, clienteId:cli[ci], criado:cri, validade:dk(off + 15), prazoDias:20, condicoes:"50% na aprovação e 50% na entrega", itens, desconto: num === 125 ? 200 : 0, obs:"",
      status:st, enviadoEm: st !== "rascunho" ? cri + 3600000 : null, aprovadoEm: st === "aprovado" ? cri + 2*DAY : null, recusadoEm: st === "recusado" ? cri + 3*DAY : null, motivoRecusa: st === "recusado" ? "Preço acima do orçado pelo cliente" : "",
      pedidoIds: peds ? peds.map(pedPorNum).filter(Boolean) : []};
    (peds || []).forEach(n => { const pid = pedPorNum(n); if (pid) o.pedidos[pid].orcamentoId = id; });
  });
  const lid = Object.entries(o.lancamentos);
  const findL = d => (lid.find(([,l]) => l.descricao === d) || [])[0] || null;
  [[-2,"PAG FORNECEDOR TEXTIL SUL",-1250,"Compra de tecido Oxford"],[-1,"TED RECEBIDA BELLA MODA",2800,"Pedido #1020"],[-1,"TARIFA BANCARIA",-12,null],[-2,"DEB AUT CELESC",-980,"Energia elétrica"],[-5,"PIX RECEBIDO LOJA AURORA",2450,"Pedido #1009"],[0,"PIX RECEBIDO CONFECCOES ABC",4200,null],[0,"VENDA CARTAO",450,null]].forEach(([off,d,v,l]) => o.extrato[uid()] = {data:dk(off), descricao:d, valor:v, lancId: l ? findL(l) : null});
  const PRECO = {VESTIDO:19.5, BLUSA:14, SHORT:12.5, OUTROS:22};
  Object.values(o.pedidos).forEach(p => { const preco = PRECO[p.tipo] || 15; p.itens = [{id:"i1", modelo:p.modelo, tipo:p.tipo, cor:p.cor, pecas:p.pecas, preco}]; p.valor = p.pecas * preco; });
  Object.values(o.pedidos).filter(p => p.entrega < dayKey(T - 7*DAY)).forEach(p => { const k = segDe(p.entrega); (o.config.semanas = o.config.semanas || {})[k] = {pago:"sim", nf:"emitida", dataPagto:dayKey(new Date(k + "T12:00:00").getTime() + 9*DAY), despPrev:1800, despReal:1650}; });
  return o;
}
async function carregarExemplo(){
  const ex = buildExample(); auditarTxt("Carregou os dados de exemplo");
  if (MODE === "db"){
    try {
      for (const t of COLS){
        const rows = Object.entries(ex[t]).map(([id,data]) => ({id, data}));
        for (let i = 0; i < rows.length; i += 200){ const {error} = await sb.from(t).upsert(rows.slice(i, i+200)); if (error) throw error; toast(`Carregando ${t}…`); }
      }
      await sb.from("config").upsert({id:"geral", data:Object.assign({}, S.config, ex.config)});
      await carregarTudo(); render(); toast("Dados de exemplo carregados.");
    } catch(e){ console.error(e); toast("Não consegui carregar o exemplo: " + (e.message||"erro")); }
  } else { Object.assign(S, ex); touch(); saveLocal(); render(); }
}
async function apagarTudo(){
  auditarTxt("Apagou todos os dados");
  if (MODE === "db"){
    try { for (const t of COLS){ const {error} = await sb.from(t).delete().neq("id", ""); if (error) throw error; } await carregarTudo(); }
    catch(e){ console.error(e); toast("Não consegui apagar tudo: " + (e.message||"erro")); return; }
  } else { COLS.forEach(c => S[c] = {}); touch(); saveLocal(); }
  render(); toast("Todos os dados foram apagados.");
}

/* ================= formatação ================= */
const pad = n => String(n).padStart(2,"0");
const hm = ms => { const d = new Date(ms); return pad(d.getHours()) + ":" + pad(d.getMinutes()); };
const clockFmt = ms => { const s = Math.floor(ms/1000); return pad(Math.floor(s/3600)) + ":" + pad(Math.floor(s%3600/60)) + ":" + pad(s%60); };
const hmin = ms => { const m = Math.floor(ms/60000); return Math.floor(m/60) + "h " + pad(m%60) + "min"; };
const dur = ms => { const m = Math.max(0, Math.round(ms/60000)); if (m < 60) return m + "min"; return Math.floor(m/60) + "h " + pad(m%60) + "min"; };
function dayKey(ms){ const d = new Date(ms); return d.getFullYear() + "-" + pad(d.getMonth()+1) + "-" + pad(d.getDate()); }
const dBR = s => { if (!s) return "—"; const p = s.split("-"); return p[2] + "/" + p[1]; };
const dBRy = s => { const p = s.split("-"); return p[2] + "/" + p[1] + "/" + p[0]; };
const quandoConc = t => t ? `Concluído em ${dBRy(dayKey(t))} às ${hm(t)}` : "Concluído";
const fmtN = n => Math.round(n).toLocaleString("pt-BR");
const dec = (n, k) => (n||0).toFixed(k == null ? 1 : k).replace(".", ",");
const quando = ms => (now() - ms) < 60000 ? "agora" : (dayKey(ms) === dayKey(now()) ? hm(ms) : dBR(dayKey(ms)));
const plural = (n, a, b) => n === 1 ? a : b;
const MESES = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
const COLORS = ["#6d4fd1","#e07a2f","#14958f","#2b6fd6","#c2457a","#5b6b80","#5466d8","#b8862a","#1a8a5a","#d0504f","#2f8fc4","#7c9a2f"];
function avatar(cid, size){
  const n = cName(cid), ini = n.split(" ").filter(Boolean).slice(0,2).map(x => x[0]).join("").toUpperCase() || "?";
  const ids = costList().map(c => c.id), i = Math.max(0, ids.indexOf(cid)), s = size || 34;
  return `<span class="av" style="background:${COLORS[i % COLORS.length]};width:${s}px;height:${s}px;font-size:${Math.round(s*.36)}px">${esc(ini)}</span>`;
}
const pill = (k, t, ic) => `<span class="pill p-${k}">${ic ? svg(ic) : ""}${esc(t)}</span>`;

/* ================= ícones ================= */
const P = {
  edit:'<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M14 6l4 4"/>',
  home:'<path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z"/>', live:'<path d="M3 12h4l3-7 4 14 3-7h4"/>', factory:'<path d="M3 21V9l6 4V9l6 4V5h4l2 16z"/><path d="M7 17h2M12 17h2"/>',
  bag:'<path d="M5 8h14l-1 13H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/><path d="M9 12h6"/>', cal:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  boxes:'<path d="M12 3 7 6v5l5 3 5-3V6z"/><path d="M7 11 2 14v5l5 3 5-3v-5M17 11l5 3v5l-5 3-5-3"/>', shield:'<path d="M12 3 4 6v6c0 4.5 3.4 8.2 8 9 4.6-.8 8-4.5 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  users:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-5.5 6.5-5.5s6.5 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.8c1.9.7 3 2.4 3 5.2"/>',
  wallet:'<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 10h18M16 15h2"/><path d="M6 6V4h12v2"/>', chart:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  file:'<path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6M9 13h7M9 17h7"/>', gear:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', bell:'<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
  shirt:'<path d="M8 3 3 6l2 4 2-1v12h10V9l2 1 2-4-5-3c0 1.7-1.8 3-4 3S8 4.7 8 3z"/>', alert:'<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17v.5"/>',
  pause:'<rect x="7" y="5" width="3.5" height="14" rx="1"/><rect x="13.5" y="5" width="3.5" height="14" rx="1"/>', play:'<path d="m7 4 13 8-13 8z"/>', check:'<path d="m5 12 5 5 9-10"/>',
  checkc:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>', xc:'<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/>', clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  left:'<path d="m15 18-6-6 6-6"/>', right:'<path d="m9 18 6-6-6-6"/>', menu:'<path d="M4 6h16M4 12h16M4 18h16"/>', down:'<path d="M12 4v12M6 11l6 6 6-6M4 20h16"/>', plus:'<path d="M12 5v14M5 12h14"/>',
  clip:'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h3"/>', radio:'<circle cx="12" cy="12" r="2"/><path d="M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8"/>',
  swap:'<path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>', box:'<path d="M3 7 12 3l9 4v10l-9 4-9-4z"/><path d="m3 7 9 4 9-4M12 11v10"/>', eye:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6"/>', logout:'<path d="M9 21H5V3h4M16 17l5-5-5-5M21 12H9"/>', trend:'<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  note:'<path d="M4 4h16v12l-4 4H4z"/><path d="M16 20v-4h4M8 9h8M8 13h5"/>', camera:'<path d="M3 8h4l2-3h6l2 3h4v12H3z"/><circle cx="12" cy="13" r="4"/>', trash:'<path d="M4 7h16M10 11v6M14 11v6M6 7l1 14h10l1-14M9 7V4h6v3"/>',
  up:'<path d="M12 20V5M5 11l7-7 7 7"/><path d="M4 21h16"/>', copy:'<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>', scissors:'<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.1 8.1 20 20M8.1 15.9 20 4"/>', lock:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  phone:'<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/>', bank:'<path d="M3 10 12 4l9 6M5 10v8M9 10v8M15 10v8M19 10v8M3 21h18"/>'
};
const svg = (k, cls) => `<svg class="i ${cls||""}" viewBox="0 0 24 24" aria-hidden="true">${P[k]||""}</svg>`;
const EMPRESA = "Confecção Modelo", empNome = () => ((S.config.empresa || {}).nome || "").trim() || EMPRESA;
const logo = sub => `<span class="logo modelo"><span>MODELO</span><small>CONFECÇÃO</small></span>`;
const kpi = (ic, k, l, v, s, extra) => `<div class="kpi"><div class="l"><span class="ki k-${k}">${svg(ic)}</span>${l}</div><div class="v num">${v}</div>${extra||""}${s?`<div class="s">${s}</div>`:""}</div>`;

/* ================= rotas ================= */
const ROUTES = ["produtos","historico","rel-pagamento","inicio","tempo-real","sacolas","cronograma","semanas","quadro","qualidade","retrabalho","orcamentos","clientes","fin-pagar","fin-receber","conciliacao","rel-producao","rel-gerencial","rel-financeiro","rel-ocorrencias","config","costureira"];
function route(){ const h = (location.hash || "").replace("#",""); return ROUTES.includes(h) ? h : "inicio"; }
window.addEventListener("hashchange", () => { ui.q = ""; ui.alerts = false; closeModal(); render(); window.scrollTo(0,0); });

/* ================= render ================= */
const keepFocus = () => { const a = document.activeElement; return a && a.id ? [a.id, a.selectionStart, a.selectionEnd] : null; };
function restore(f){ if (!f) return; const el = document.getElementById(f[0]); if (el){ el.focus(); try { if (f[1] != null) el.setSelectionRange(f[1], f[2]); } catch(e){} } }
function render(){
  syncTipos();
  const r = route(), root = $("#root"), f = keepFocus();
  if (MODE === "loading" || MODE === "carregando"){ root.innerHTML = `<div class="empty"><h3>${MODE === "carregando" ? "Carregando os dados…" : "Abrindo o sistema…"}</h3></div>`; return; }
  if (MODE === "db" && !SESSION){ root.innerHTML = viewLogin(); bindLogin(); restore(f); return; }
  if (MODE === "db" && ROLE !== "admin"){ root.innerHTML = `<div class="login"><div class="lcard">${logo(true)}<h2>Acesso sem permissão</h2><p>Este usuário ainda não foi liberado como administrador. Siga o passo 3 do guia de instalação.</p><button class="btn pri big" id="sair-x">Sair</button></div></div>`; $("#sair-x").addEventListener("click", sair); return; }
  const V = {costureira:vAppProducao, inicio:vInicio, "tempo-real":vLive, sacolas:vSacolas, cronograma:vCrono, semanas:vSemanas, quadro:vQuadro, qualidade:vQualidade, retrabalho:vRetrabalho, orcamentos:vOrcamentos, clientes:vClientes,
    "fin-pagar":() => vFinLista("pagar"), "fin-receber":() => vFinLista("receber"), conciliacao:vConciliacao, "rel-producao":vRel, "rel-gerencial":vRel, "rel-ocorrencias":vRel, "rel-financeiro":vRelFin, "rel-pagamento":vPagamento, historico:vHistorico, produtos:vProdutos, config:vConfig};
  const res = (hasData() || ["config","costureira"].includes(r)) ? V[r]() : {title:"Início", body:emptyState()};
  const al = alertas();
  const inG = ks => ks.includes(r);
  const top = (k,l,ic,extra) => `<a href="#${k}" class="${r===k?"on":""}">${svg(ic)}${l}${extra||""}</a>`;
  const head = (k,l,ic,ks) => `<a href="#${k}" class="${inG(ks)?"act":""}">${svg(ic)}${l}</a>`;
  const sub = (k,l,ic) => `<a href="#${k}" class="sub ${r===k?"on":""}">${svg(ic)}${l}</a>`;
  const QK = ["qualidade","retrabalho"], RK = ["rel-producao","rel-gerencial","rel-pagamento","rel-financeiro","rel-ocorrencias"];
  const FK = ["fin-pagar","fin-receber","conciliacao"];
  const grupoMenu = (ks, k, l, ic, subs) => inG(ks) ? head(k, l, ic, ks) + subs.map(x => sub(...x)).join("") : top(k, l, ic);
  // menu enxuto: o dia a dia em cima; grupos só abrem quando você está dentro deles
  const NAV = `${logo(false)}
    ${top("inicio","Início","home")}${top("cronograma","Pedidos e liberação","cal")}${top("tempo-real","Tempo real","live",'<span class="livepill">AO VIVO</span>')}
    <div class="grp">Produção</div>
    ${top("sacolas","Sacolas e pacotes","bag")}${top("quadro","Quadro de costura","grid")}${top("produtos","Biblioteca de modelos","shirt")}${grupoMenu(QK, "qualidade","Qualidade","shield", [["qualidade","Checklist","clip"],["retrabalho","Retrabalho","swap"]])}
    <div class="grp">Vendas</div>
    ${top("orcamentos","Orçamentos","file")}${top("semanas","Grupos semanais","wallet")}${top("clientes","Clientes","users")}
    <div class="grp">Controle</div>
    ${grupoMenu(FK, "fin-pagar","Financeiro","wallet", [["fin-pagar","Contas a pagar","down"],["fin-receber","Contas a receber","trend"],["conciliacao","Conciliação bancária","bank"]])}
    ${top("historico","Histórico","clock")}
    ${grupoMenu(RK, "rel-gerencial","Relatórios","chart", [["rel-gerencial","Gerenciais","file"],["rel-producao","Por costureira","factory"],["rel-pagamento","Pagamento","wallet"],["rel-financeiro","Financeiro","wallet"],["rel-ocorrencias","Ocorrências","note"]])}
    <div class="foot">${top("costureira","App da produção","phone")}${top("config","Configurações","gear")}</div>`;
  const nm = userName || "Gestão", ini = nm.split(" ").slice(0,2).map(x=>x[0]).join("").toUpperCase();
  const MN = [["tempo-real","Ao vivo","live"],["cronograma","Pedidos","clip"],["orcamentos","Orçamentos","file"],["fin-pagar","Financeiro","wallet"]];
  const banner = MODE === "local" ? `<div class="banner"><b>Versão de demonstração.</b> Empresas, pessoas e valores são fictícios. Pode clicar à vontade.</div>` : "";
  const live = res.live ? '<span class="live-tag">AO VIVO</span>' : "";
  root.innerHTML = `<div class="app">
    <nav class="side" aria-label="Menu principal">${NAV}</nav>
    <div class="content">
      <header class="topbar">
        <div class="search">${svg("search")}<input id="q" type="search" placeholder="${r==="tempo-real"?"Buscar sacola, pedido, cliente...":"Buscar no sistema..."}" value="${esc(ui.q)}" autocomplete="off" aria-label="Buscar">${searchResults()}</div>
        <div class="tb-right">
          <span class="sync"><span class="dot"></span>${"Sincronizado agora"}</span>
          <div style="position:relative"><button class="bell" id="bell" aria-label="Alertas">${svg("bell")}${al.length?`<b>${al.length}</b>`:""}</button>${ui.alerts?alertBox(al):""}</div>
          <div class="me"><span class="av" style="background:var(--accent);width:34px;height:34px;font-size:12px">${esc(ini)}</span><div><b style="font-weight:600">${esc(nm.split(" ")[0])}</b><small>Admin</small></div>${MODE === "db" ? `<button class="bell" id="senha-adm" title="Trocar minha senha" aria-label="Trocar minha senha">${svg("lock")}</button>` : ""}<button class="bell" id="sair-adm" title="Sair" aria-label="Sair">${svg("logout")}</button></div>
        </div>
      </header>
      <main class="main">
        <div class="mtop"><div><small>Olá, ${esc(nm.split(" ")[0])}</small><h1>${res.mtitle||res.title}${live}</h1></div>
          <div style="position:relative"><button class="bell" id="bell-m" aria-label="Alertas">${svg("bell")}${al.length?`<b>${al.length}</b>`:""}</button>${ui.alerts?alertBox(al):""}</div></div>
        <div class="head"><div><h1>${res.title}${live}</h1>${res.sub?`<p>${res.sub}</p>`:""}</div>${res.right||""}</div>
        ${banner}${res.pre||""}${res.body}
      </main>
    </div>
    <nav class="mnav" aria-label="Menu">${MN.map(([k,l,ic]) => `<a href="#${k}" class="${k===r?"on":""}">${svg(ic)}<span>${l}</span></a>`).join("")}<button id="mmenu">${svg("menu")}<span>Menu</span></button></nav>
  </div>`;
  bindMain(); restore(f);
}
function alertBox(al){ return `<div class="alerts">${al.length ? al.map(a => `<a href="${a.go}" ${a.ped?`data-ped="${a.ped}"`:""} ${a.insp?`data-insp="${a.insp}"`:""}><span class="ic k-${a.k}">${svg(a.ic)}</span><span><b style="font-weight:600">${esc(a.t)}</b><br><span class="muted">${esc(a.s)}</span></span></a>`).join("") : '<div class="muted" style="padding:10px">Nenhum alerta agora.</div>'}</div>`; }
function searchResults(){
  const q = ui.q.trim().toLowerCase(); if (!q) return "";
  const ss = list("sacolas").filter(s => (s.codigo + " " + cliOfSac(s)).toLowerCase().includes(q)).slice(0,5);
  const ps = list("pedidos").filter(p => ("#" + p.numero + " " + p.numero + " " + cliName(p.clienteId) + " " + p.produto).toLowerCase().includes(q)).slice(0,4);
  const cl = list("clientes").filter(c => c.nome.toLowerCase().includes(q)).slice(0,3);
  const os = list("orcamentos").filter(o => ("orçamento " + o.numero + " " + cliName(o.clienteId)).toLowerCase().includes(q)).slice(0,3);
  const cs = costList().filter(c => c.nome.toLowerCase().includes(q)).slice(0,3);
  if (!ss.length && !ps.length && !cl.length && !cs.length && !os.length) return `<div class="results"><a>Nada encontrado para “${esc(ui.q)}”</a></div>`;
  return `<div class="results">${os.map(o => `<a href="#orcamentos" data-orc="${o.id}"><span><b>Orçamento ${o.numero}</b> · ${esc(cliName(o.clienteId))}</span><small>Orçamento</small></a>`).join("")}${ss.map(s => `<a href="#sacolas" data-sac="${s.id}"><span><b>${esc(s.codigo)}</b> · ${esc(cliOfSac(s))}</span><small>Sacola</small></a>`).join("")}${ps.map(p => `<a href="#cronograma" data-ped="${p.id}"><span><b>#${p.numero}</b> · ${esc(cliName(p.clienteId))}</span><small>Pedido</small></a>`).join("")}${cl.map(c => `<a href="#clientes" data-cli="${c.id}"><span>${esc(c.nome)}</span><small>Cliente</small></a>`).join("")}${cs.map(c => `<a href="#rel-producao" data-rc="${c.id}"><span>${esc(c.nome)}</span><small>Costureira</small></a>`).join("")}</div>`;
}
// checklist do primeiro uso: some sozinho quando tudo está feito (ou quando a gestão esconde)
function passos(){
  if (S.config.passosOk) return "";
  const e = S.config.empresa || {}, peds = list("pedidos"), comecou = list("sacolas").some(s => s.atividades.some(a => a.inicio));
  const it = [
    ["Dados da empresa", "Nome, CNPJ e telefone saem no orçamento e no romaneio.", !!(e.doc || e.telefone), "#config", "Preencher"],
    ["Costureiras", "Cadastre o nome de cada costureira.", list("costureiras").length > 0, "#config", "Cadastrar"],
    ["Modelos e etapas", "Confira as etapas de cada tipo de peça e cadastre os modelos.", modelosCfg().length > 0, "#config", "Conferir"],
    ["Primeiro pedido", "Crie o pedido com as peças, as sacolas e os pacotes.", peds.length > 0, "novo-pedido", "Criar pedido"],
    ["Liberar para hoje", "Só o que você libera aparece no celular das costureiras.", peds.some(p => p.liberadoDia || p.liberado), "#cronograma", "Liberar"],
    ["Link para as costureiras", "Envie o link (ou o QR code) para o celular de cada uma.", comecou, "#costureira", "Ver o link"]];
  const feitos = it.filter(x => x[2]).length; if (feitos === it.length) return "";
  return `<section class="panel passos"><div class="ps-h"><div><b>Primeiros passos</b><span class="muted">${feitos} de ${it.length} feitos · siga a ordem e o sistema fica pronto para usar</span></div>${canWrite ? `<button class="btn sm" data-passos="ok">Esconder</button>` : ""}</div>
    <div class="bar" style="margin:10px 0 14px"><i style="width:${feitos/it.length*100}%"></i></div>
    <ol class="ps-l">${it.map(([t, d, ok, go, bt], i) => `<li class="${ok ? "ok" : ""}"><span class="ps-n">${ok ? svg("check") : i + 1}</span><div><b>${t}</b><span>${d}</span></div>${ok ? `<span class="pill ok">Feito</span>` : go.startsWith("#") ? `<a class="btn sm pri" href="${go}">${bt}</a>` : `<button class="btn sm pri" data-act="${go}">${bt}</button>`}</li>`).join("")}</ol></section>`;
}
function emptyState(){
  return passos() + `<div class="panel"><div class="empty"><h3>Nenhum dado cadastrado ainda</h3><p>Cadastre as costureiras e os clientes, depois crie o primeiro pedido no Cronograma. As sacolas e as atividades aparecem no app da produção assim que o pedido é criado.</p>
    <div class="row" style="justify-content:center">${canWrite?'<button class="btn pri" data-act="exemplo">Carregar dados de exemplo</button>':""}<a class="btn" href="#config">Cadastrar costureiras</a></div></div></div>`;
}

/* ---------- gráficos ---------- */
function barChart(items, meta, opt){
  opt = opt || {}; const W = 600, H = opt.h || 230, L = 34, B = 24, T = 18, n = Math.max(items.length,1);
  const max = Math.max(meta||0, ...items.map(i => i.v), 10), step = Math.pow(10, Math.floor(Math.log10(max/3))), nice = Math.ceil(max/3/step)*step*3;
  const y = v => T + (H - T - B) * (1 - v / nice), bw = (W - L - 6) / n;
  let g = ""; for (let k = 0; k <= 3; k++){ const v = nice*k/3; g += `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L-8}" y="${y(v)+3.5}" text-anchor="end">${fmtN(v)}</text>`; }
  const maxV = Math.max(...items.map(i => i.v));
  const bars = items.map((it,i) => { const x = L + 3 + i*bw + bw*.2, w = bw*.6, hgt = Math.max(0, y(0) - y(it.v));
    const lbl = it.v && (opt.todos || it.v === maxV || it.ghost) && !opt.nolbl ? `<text x="${x+w/2}" y="${y(it.v)-6}" text-anchor="middle" style="fill:var(--fg);font-weight:600;font-size:11px">${fmtN(it.v)}</text>` : "";
    return `<rect x="${x}" y="${y(it.v)}" width="${w}" height="${hgt}" rx="3" fill="var(--accent)" ${it.ghost?'fill-opacity=".3" stroke="var(--accent)" stroke-dasharray="4 3"':""}/>${lbl}${it.lab?`<text x="${x+w/2}" y="${H-6}" text-anchor="middle" ${it.ghost?'style="fill:var(--accent);font-weight:600"':""}>${esc(it.lab)}</text>`:""}`; }).join("");
  const m = meta ? `<line x1="${L}" x2="${W}" y1="${y(meta)}" y2="${y(meta)}" stroke="var(--fg-2)" stroke-dasharray="6 5" stroke-width="1.4"/>` : "";
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico de barras">${g}${bars}${m}</svg>`;
}
function ring(p, size, light){
  const r = 30, c = 2*Math.PI*r;
  return `<svg viewBox="0 0 76 76" width="${size||96}" height="${size||96}" role="img" aria-label="${p}%"><circle cx="38" cy="38" r="${r}" fill="none" stroke="${light?"var(--surface-2)":"rgba(255,255,255,.15)"}" stroke-width="8"/><circle cx="38" cy="38" r="${r}" fill="none" stroke="#5b9bff" stroke-width="8" stroke-linecap="round" stroke-dasharray="${c*Math.min(p,100)/100} ${c}" transform="rotate(-90 38 38)"/><text x="38" y="43" text-anchor="middle" fill="${light?"var(--fg)":"#fff"}" font-size="15" font-weight="700" font-family="Poppins,sans-serif">${p}%</text></svg>`;
}
function donut(parts, total){
  const r = 32, c = 2*Math.PI*r, sum = parts.reduce((a,p) => a + p.v, 0) || 1; let off = 0;
  const segs = parts.map(p => { const len = c * p.v / sum, s = `<circle cx="45" cy="45" r="${r}" fill="none" stroke="${p.color}" stroke-width="13" stroke-dasharray="${len} ${c-len}" stroke-dashoffset="${-off}" transform="rotate(-90 45 45)"/>`; off += len; return s; }).join("");
  return `<svg viewBox="0 0 90 90" width="150" height="150" role="img" aria-label="Status dos pedidos">${segs}<text x="45" y="41" text-anchor="middle" style="fill:var(--fg-3);font-size:8px;font-family:Poppins">Total</text><text x="45" y="55" text-anchor="middle" style="fill:var(--fg);font-size:15px;font-weight:700;font-family:Poppins">${total}</text></svg>`;
}

/* ---------- Início (Dashboard) ---------- */
function rangeMes(){ const [y,m] = (ui.mes || dayKey(now()).slice(0,7)).split("-").map(Number); const ini = new Date(y, m-1, 1).getTime(), fim = Math.min(new Date(y, m, 1).getTime(), hoje0() + DAY); return [ini, fim]; }
function mesesOpts(){ const o = []; const d = new Date(); d.setDate(1); for (let i = 0; i < 6; i++){ const k = d.getFullYear()+"-"+pad(d.getMonth()+1), f = new Date(d.getFullYear(), d.getMonth()+1, 0); o.push([k, `01/${pad(d.getMonth()+1)}/${d.getFullYear()} – ${pad(f.getDate())}/${pad(d.getMonth()+1)}/${d.getFullYear()}`]); d.setMonth(d.getMonth()-1); } return o; }
// peças prontas (acabamento) por dia, no período escolhido no gráfico do Início
function pecasPorDia(){
  const per = ui.pdPer || "14", fim = hoje0() + DAY, ini = per === "mes" ? rangeMes()[0] : hoje0() - (+per - 1) * DAY, fimR = per === "mes" ? rangeMes()[1] : fim;
  const pr = {}, todas = {}; eventos().forEach(e => { if (e.tipo === "pecas" && e.t >= ini && e.t < fimR){ const k = dayKey(e.t); todas[k] = (todas[k] || 0) + e.n; } if (e.tipo === "pronto" && e.t >= ini && e.t < fimR){ const k = dayKey(e.t); pr[k] = (pr[k] || 0) + e.n; } });
  const dias = []; for (let t = ini; t < fimR; t += DAY){ const k = dayKey(t + 3600000); dias.push({k, lab: dBR(k).slice(0, 5), prontas: pr[k] || 0, todas: todas[k] || 0}); }
  const trab = dias.filter(d => d.prontas > 0), total = dias.reduce((a, d) => a + d.prontas, 0);
  return {dias, total, media: trab.length ? total / trab.length : 0, melhor: trab.slice().sort((a, b) => b.prontas - a.prontas)[0]};
}
function vInicio(){
  const [ini, fim] = rangeMes(), meta = S.config.meta || 450;
  const pecas = pecasEntre(ini, fim), fin = list("sacolas").filter(s => s.status === "concluida" && s.fim >= ini && s.fim < fim).length;
  const pedAnd = list("pedidos").filter(p => !pedConcluido(p.id));
  const orcAb = list("orcamentos").filter(o => o.status === "rascunho" || o.status === "enviado");
  const pd = pecasPorDia(), days = pd.dias.map(d => ({lab: d.lab, v: d.prontas, ghost: d.k === dayKey(now())}));
  const peds = list("pedidos"), stc = {prod:0, conc:0, paus:0, atr:0};
  peds.forEach(p => { if (pedConcluido(p.id)) stc.conc++; else if (diasAte(p.entrega) < 0) stc.atr++; else { const ss = sacsDoPedido(p.id); if (ss.some(s => s.status === "pausada") && !ss.some(s => s.status === "andamento")) stc.paus++; else stc.prod++; } });
  const tot = peds.length || 1, pct = v => Math.round(v/tot*100) + "%";
  const parts = [{l:"Em produção", v:stc.prod, color:"#1d5fe0"},{l:"Concluídos", v:stc.conc, color:"#22c3a6"},{l:"Pausados", v:stc.paus, color:"#f5a524"},{l:"Atrasados", v:stc.atr, color:"#e5484d"}];
  const venc = pedAnd.sort((a,b) => a.entrega.localeCompare(b.entrega)).slice(0,6);
  const ps = passos(), me = mediasEtapa(ini, fim), meTot = me.reduce((a, o) => ({n:a.n + o.n, ms:a.ms + o.ms}), {n:0, ms:0}), meMax = Math.max(1, ...me.map(o => o.med));
  const painelEt = `<section class="panel" style="margin-top:16px"><div class="ph2">Tempo médio por etapa<span class="r muted" style="font-size:12.5px;font-weight:500">${fmtN(meTot.n)} ${plural(meTot.n, "etapa concluída", "etapas concluídas")} no mês · média geral <b class="num">${meTot.n ? minTxt(meTot.ms / meTot.n) : "—"}</b></span><a class="r" href="#rel-producao" style="margin-left:14px">Por funcionária</a></div>
    <div class="tbl-wrap"><table><thead><tr><th>Tipo</th><th>Etapa</th><th class="r">Concluídas</th><th style="width:34%">Tempo médio</th><th class="r">Mais rápida</th><th class="r">Mais demorada</th><th class="r">Costureiras</th></tr></thead><tbody>
    ${me.map((o, i) => `<tr${i && me[i-1].tipo !== o.tipo ? ' class="sep"' : ""}><td>${i && me[i-1].tipo === o.tipo ? "" : pill("acc", TIPO_NOME[o.tipo] || o.tipo)}</td><td><b style="font-weight:600">${esc(o.etapa)}</b></td><td class="r num">${o.n}</td><td><div class="prog"><div class="bar"><i style="width:${Math.round(o.med / meMax * 100)}%"></i></div><span class="num" style="min-width:64px;text-align:right"><b>${minTxt(o.med)}</b></span></div></td><td class="r num">${minTxt(o.min)}</td><td class="r num">${minTxt(o.max)}</td><td class="r num">${o.nCost}</td></tr>`).join("") || '<tr><td colspan="7" class="muted">Nenhuma etapa concluída neste mês.</td></tr>'}</tbody></table></div>
    <p class="muted" style="margin:6px 0 0;font-size:12px">Tempo de cada etapa de um pacote, do começo ao fim, já sem as pausas. Etapas feitas fora não entram.</p></section>`;
  return {title:"Dashboard", mtitle:"Início", right:`<label class="pick">${svg("cal")}<select id="f-mes" aria-label="Período">${mesesOpts().map(([k,l]) => `<option value="${k}" ${(ui.mes||dayKey(now()).slice(0,7))===k?"selected":""}>${l}</option>`).join("")}</select></label>`, body:`${ps}
  <div class="kpis k4">
    <div class="kpi side-ic"><div><div class="l" style="color:var(--ok);font-weight:500">Produção</div><div class="v num">${fmtN(pecas)}</div><div class="s">peças</div></div><span class="ki k-ok">${svg("check")}</span></div>
    <div class="kpi side-ic"><div><div class="l">Sacolas finalizadas</div><div class="v num">${fin}</div><div class="s">no mês</div></div><span class="ki k-acc">${svg("clock")}</span></div>
    <div class="kpi side-ic"><div><div class="l">Pedidos em andamento</div><div class="v num">${pedAnd.length}</div><div class="s">${(n => n + " " + plural(n,"atrasado","atrasados"))(pedAnd.filter(p => diasAte(p.entrega) < 0).length)}</div></div><span class="ki k-acc">${svg("clip")}</span></div>
    <a class="kpi side-ic" href="#orcamentos" style="text-decoration:none;color:inherit"><div><div class="l">Orçamentos em aberto</div><div class="v num">${orcAb.length}</div><div class="s">${brl(orcAb.reduce((a,o) => a + totOrc(o).total, 0))}</div></div><span class="ki k-acc">${svg("file")}</span></a>
  </div>
  <div class="g-dash">
    <section class="panel"><div class="ph2">Peças prontas por dia <span class="pd-per">${[["7","7 dias"],["14","14 dias"],["30","30 dias"],["mes","Mês"]].map(([k,l]) => `<button class="${(ui.pdPer||"14")===k?"on":""}" data-pdper="${k}">${l}</button>`).join("")}</span><span class="r legend"><span><i style="background:var(--accent)"></i>Produzido</span><span><i style="border-top:2px dashed var(--fg-2);height:0;border-radius:0;width:14px"></i>Meta</span></span></div>
      <div class="pd-res"><span>Total <b class="num">${fmtN(pd.total)}</b> peças</span><span>Média <b class="num">${fmtN(Math.round(pd.media))}</b> por dia trabalhado</span><span>Melhor dia <b class="num">${pd.melhor ? fmtN(pd.melhor.prontas) + " · " + dBR(pd.melhor.k).slice(0, 5) : "—"}</b></span><button class="btn sm" data-pdxls>${svg("down")} Baixar Excel</button></div>
      <div class="chart">${barChart(days, meta, days.length <= 16 ? {todos:true} : {nolbl:true})}</div><p class="muted" style="margin:6px 0 0;font-size:12px">Conta as peças dos pacotes que ficaram prontos em cada dia (todas as etapas concluídas), no dia do “Concluído em”. A linha tracejada é a meta da fábrica (${fmtN(meta)} por dia).</p></section>
    <section class="panel"><div class="ph2">Status dos pedidos</div><div class="dwrap">${donut(parts, peds.length)}<div class="dlegend" style="flex:1;min-width:150px">${parts.map(p => `<div><i style="background:${p.color}"></i><span>${p.l}</span><b class="num">${pct(p.v)}</b></div>`).join("")}</div></div></section>
  </div>
  <div class="g-dash" style="margin-top:16px">
    <section class="panel"><div class="ph2">Próximos vencimentos<a class="r" href="#cronograma">Ver cronograma</a></div><div class="tbl-wrap"><table><thead><tr><th>Cliente</th><th>Pedido</th><th>Vencimento</th><th>Andamento</th><th>Status</th></tr></thead><tbody>
      ${venc.map(p => { const [k,t] = pedSit(p), pr = Math.round(pedProg(p.id)*100); return `<tr class="click" data-ped="${p.id}"><td>${esc(cliName(p.clienteId))}</td><td class="num">#${p.numero}</td><td class="num">${dBRy(p.entrega)}</td><td><div class="prog"><div class="bar ${k==="bad"?"bad":k==="warn"?"warn":""}"><i style="width:${pr}%"></i></div><span class="num">${pr}%</span></div></td><td>${pill(k==="ok"?"ok":k, k==="ok"?"Em dia":t)}</td></tr>`; }).join("") || '<tr><td colspan="5" class="muted">Nenhum pedido em andamento.</td></tr>'}
    </tbody></table></div></section>
    <section class="panel"><div class="ph2">Ações rápidas</div><div class="qa">
      <button data-act="novo-orc">${svg("file")}Novo orçamento</button><button data-act="novo-pedido">${svg("plus")}Novo pedido</button><button data-act="nova-despesa">${svg("down")}Lançar despesa</button><button data-act="novo-receb">${svg("trend")}Registrar recebimento</button><button data-act="importar-extrato">${svg("bank")}Importar extrato bancário</button></div></section>
  </div>${painelEt}`};
}

/* ---------- Tempo real ---------- */
function vLive(){
  const cs = ativas(), est = cs.map(c => [c, ...estadoCost(c.id)]);
  const prod = est.filter(e => e[1] === "andamento"), pau = est.filter(e => e[1] === "pausada"), ag = est.filter(e => e[1] === "aguardando");
  const h0 = hoje0(), meta = S.config.meta || 450, metaH = Math.round(meta/8.5);
  const pcHoje = pecasEntre(h0, h0 + DAY), etHoje = pecasEntre(h0, h0 + DAY, null, true), sacAnd = list("sacolas").filter(s => s.status === "andamento" || s.status === "pausada").length;
  const concHoje = list("sacolas").filter(s => s.status === "concluida" && s.fim >= h0).length, al = alertas();
  const motivos = {}; pau.forEach(e => { const m = (e[2].pausaMotivo||"pausa").toLowerCase(); motivos[m] = (motivos[m]||0)+1; });
  const minP = s => Math.max(1, Math.round((now() - s.pausaInicio)/60000));
  const card = ([c, st, s]) => {
    if (st === "aguardando"){ const u = ultimaConcl(c.id);
      return `<div class="sew aguardando"><div class="who">${avatar(c.id)}<div><b>${esc(c.nome)}</b><em>${u ? `Concluiu ${esc(u.codigo)} · ${esc(u.etapa)} · ${hm(u.fim)}` : "Sem atividade hoje"}</em></div></div><div class="meta">${pill("idle","Aguardando")}${u && u.fim >= h0 ? `<span class="t">${svg("clock")}${dur(now()-u.fim)}</span>` : ""}</div><div class="pr"><div class="bar"><i style="width:0"></i></div><span>—</span></div></div>`; }
    const p = Math.round((s.feitas||0)/s.pecas*100);
    return `<div class="sew ${st}"><div class="who">${avatar(c.id)}<div><b>${esc(c.nome)}</b><em>${esc(s.codigo)} · ${esc(s.etapa)}</em></div></div>
      <div class="meta">${st === "pausada" ? pill("warn", s.pausaMotivo||"Pausa", "pause") + `<span class="t">${svg("clock")}há ${minP(s)}min</span>` : pill("ok","Produzindo") + `<span class="t num">${svg("clock")}${hmin(prodMs(s))}</span>`}</div>
      <div class="pr"><div class="bar ${st==="pausada"?"warn":""}"><i style="width:${p}%"></i></div><span class="num">${s.feitas||0}/${s.pecas} peças</span></div></div>`;
  };
  const ordem = [...prod, ...pau, ...ag];
  const feedEv = eventos().map(e => ({t:e.t, html:feedItem(e)}));
  list("inspecoes").filter(i => i.resultado === "reprovada").forEach(i => feedEv.push({t:i.data, html:["k-bad","xc",`<b>Qualidade:</b> ${esc((S.sacolas[i.sacolaId]||{}).codigo || "#"+(S.pedidos[i.pedidoId]||{}).numero)} reprovada · ${esc((i.motivo||"").toLowerCase())}`]}));
  const feed = feedEv.sort((a,b) => b.t - a.t).slice(0,12).map(e => { const q = quando(e.t); return `<div><span class="ic ${e.html[0]}">${svg(e.html[1])}</span><span>${e.html[2]}</span><time class="num ${q==="agora"?"now":""}">${q}</time></div>`; }).join("") || '<p class="muted">Nenhum registro ainda.</p>';
  const hrs = {}; eventos().forEach(e => { if (e.tipo==="conclusao" && !e.x && !e.atv.externa && e.t >= h0){ const k = new Date(e.t).getHours(); hrs[k] = (hrs[k]||0) + (e.n != null ? e.n : e.sac.pecas || 0); } });
  const hN = new Date().getHours(), hl = []; for (let h = Math.min(7,hN); h <= hN; h++) hl.push(h);
  const chart = barChart(hl.slice(-10).map(h => ({lab: h===hN ? "agora" : pad(h)+"h", v: hrs[h]||0, ghost: h===hN})), metaH, {h:180});
  const peds = list("pedidos").filter(p => !pedConcluido(p.id)).sort((a,b) => a.entrega.localeCompare(b.entrega)).slice(0,5);
  const pedT = `<div class="tbl-wrap"><table><thead><tr><th>Pedido</th><th>Cliente</th><th>Andamento</th><th>Entrega</th><th>Situação</th></tr></thead><tbody>${peds.map(p => { const [k,t,ic] = pedSit(p), pr = Math.round(pedProg(p.id)*100); return `<tr class="click" data-ped="${p.id}"><td class="num"><b>#${p.numero}</b></td><td>${esc(cliName(p.clienteId))}</td><td><div class="prog"><div class="bar ${k==="bad"?"bad":k==="warn"?"warn":""}"><i style="width:${pr}%"></i></div><span class="num">${pr}%</span></div></td><td class="num">${dBR(p.entrega)}</td><td>${pill(k,t,ic)}</td></tr>`; }).join("")||'<tr><td colspan="5" class="muted">Nenhum pedido em andamento.</td></tr>'}</tbody></table></div>`;
  // celular
  const pct = Math.min(100, Math.round(pcHoje/meta*100)), desde = pecasEntre(now()-3600000, now()+1);
  const lastC = atvList().filter(a => a.fim).sort((a,b) => b.fim - a.fim)[0];
  const mob = `<div class="m-only"><div class="stack">
    ${lastC ? `<div class="mcard"><span class="ic sq k-ok" style="width:42px;height:42px;border-radius:12px">${svg("checkc")}</span><div style="flex:1;min-width:0"><b>${esc(lastC.codigo)} · ${esc(lastC.etapa)} concluída</b><span>${esc(cName(lastC.costureira))} · ${lastC.feitas} peças · ${esc(cliOfSac(lastC))}</span></div><span class="num" style="font-size:12px;color:var(--ok);font-weight:600;align-self:flex-start">${hm(lastC.fim)}</span></div>` : ""}
    <div class="mhero">${ring(pct, 92)}<div><div class="lbl">Peças prontas hoje <small>(pacotes com todas as etapas concluídas)</small></div><div class="big num">${fmtN(pcHoje)} <span>/ ${fmtN(meta)} meta</span></div><div class="up">+${fmtN(desde)} prontas na última hora · ${fmtN(etHoje)} costuradas em todas as etapas</div></div>
      <div class="minis"><div><b><i style="background:#3cd18a"></i>${prod.length}</b>produzindo</div><div><b><i style="background:#f5a524"></i>${pau.length}</b>em pausa</div><div><b><i style="background:#9aa7bb"></i>${ag.length}</b>aguardando</div></div></div>
    <div class="ph2" style="margin:4px 0 -6px">Costureiras agora<a class="r" href="#quadro">Ver quadro</a></div>
    <section class="panel" style="padding:4px 16px"><div class="clist">${ordem.map(([c,st,s]) => { const u = ultimaConcl(c.id);
      return `<div>${avatar(c.id,38)}<div><b>${esc(c.nome)}</b><em>${s ? `${esc(s.codigo)} · ${esc(s.etapa)} · ${s.feitas||0}/${s.pecas}` : u ? `Concluiu ${esc(u.codigo)} · ${esc(u.etapa)}` : "Sem atividade"}</em></div><div class="rt">${st==="andamento" ? pill("ok","Produzindo") + `<span class="num">${hmin(prodMs(s))}</span>` : st==="pausada" ? pill("warn", s.pausaMotivo||"Pausa") + `<span class="num">há ${minP(s)}min</span>` : pill("idle","Aguardando") + `<span class="num">${u && u.fim >= h0 ? dur(now()-u.fim) : ""}</span>`}</div></div>`; }).join("") || '<p class="muted">Cadastre costureiras.</p>'}</div></section>
    ${al[0] ? `<a class="malert" href="${al[0].go}" ${al[0].ped?`data-ped="${al[0].ped}"`:""}><span class="ic">${svg("alert")}</span><div><b>${esc(al[0].t)}</b>${esc(al[0].s)}</div>${svg("right")}</a>` : ""}
    <section class="panel"><div class="ph2">Atividade ao vivo</div><div class="feed">${feed}</div></section></div></div>`;
  const dt = new Date(), wd = dt.toLocaleDateString("pt-BR",{weekday:"long"});
  const semLib = !liberadosHoje().length && list("pedidos").some(pedAberto);
  const pzA = pausaAgora(PZ()), bPz = pzA ? `<div class="banner" style="background:var(--warn-soft)">${svg("clock")}<span><b style="color:var(--warn)">${esc(pzA.nome)} até ${hm(pzA.ate)}.</b> Pausa programada: o tempo das etapas em andamento não está contando.</span></div>` : "";
  return {title:"Produção em tempo real", mtitle:"Produção ao vivo", live:true, sub:"Atualiza sozinho a cada registro das costureiras", pre: bPz + (semLib ? `<div class="banner" style="background:var(--bad-soft);border-color:#f3c4c4"><b style="color:var(--bad)">Nenhum pedido liberado para hoje.</b> As costureiras não veem sacolas no app. <a href="#cronograma" style="font-weight:600">Liberar agora</a></div>` : ""),
    right:`<div class="clock d-only">${wd.charAt(0).toUpperCase()+wd.slice(1)}, ${dt.toLocaleDateString("pt-BR")}<b class="num" data-clock>${dt.toLocaleTimeString("pt-BR")}</b></div>`, body:`
  <div class="d-only"><div class="kpis">
    ${kpi("users","ok","Produzindo agora", `${prod.length}<small>de ${cs.length} costureiras</small>`, `${ag.length} sem atividade no momento`)}
    ${kpi("pause","warn","Em pausa", `${pau.length}<small>${plural(pau.length,"costureira","costureiras")}</small>`, Object.entries(motivos).map(([m,n]) => `${n} ${m}`).join(" · ") || "Ninguém em pausa")}
    ${kpi("bag","acc","Sacolas em andamento", `${sacAnd}<small>sacolas</small>`, `${concHoje} ${plural(concHoje,"sacola pronta","sacolas prontas")} hoje`)}
    ${kpi("shirt","acc","Peças prontas hoje", `${fmtN(pcHoje)}<small>/ ${fmtN(meta)} meta</small>`, `pacotes com todas as etapas concluídas · ${fmtN(etHoje)} costuradas em todas as etapas`, `<div class="bar"><i style="width:${Math.min(100,pcHoje/meta*100)}%"></i></div>`)}
    ${kpi("alert","bad","Precisa de atenção", `${al.length}<small>${plural(al.length,"alerta","alertas")}</small>`, "Atraso · avisos · qualidade")}
  </div>
  <div class="g-live">
    <section class="panel"><div class="ph2">${svg("grid")} Quadro de costura agora<span class="r legend"><span style="color:var(--ok)"><i style="background:var(--ok)"></i>Produzindo</span><span style="color:var(--warn)"><i style="background:var(--warn)"></i>Em pausa</span><span style="color:var(--accent)"><i style="background:var(--idle)"></i>Aguardando</span></span></div><div class="board">${ordem.map(card).join("") || '<p class="muted">Cadastre costureiras em Configurações.</p>'}</div></section>
    <section class="panel"><div class="ph2">${svg("radio")} Atividade ao vivo<a class="r" href="#sacolas">Ver tudo</a></div><div class="feed">${feed}</div></section>
  </div>
  <div class="g-bottom">
    <section class="panel"><div class="ph2">${svg("chart")} Peças por hora · hoje <small class="muted" style="font-weight:400;font-size:12px">· conta o pacote quando a etapa é concluída</small><span class="r legend"><span style="color:var(--accent)"><i style="background:var(--accent)"></i>Produzido</span><span style="color:var(--accent)"><i style="border-top:2px dashed var(--fg-2);height:0;border-radius:0;width:14px"></i>Meta ${metaH}/h</span></span></div><div class="chart">${chart}</div></section>
    <section class="panel"><div class="ph2">${svg("clip")} Pedidos em andamento<a class="r" href="#cronograma">Ver cronograma</a></div>${pedT}</section>
  </div></div>${mob}`};
}
function feedItem(e){
  const s = e.sac, n = `<b>${e.c ? esc(cName(e.c)) : "Gestão"}</b>`, c = esc(s.codigo) + (e.etapa ? " · " + esc(e.etapa) : "");
  if (e.tipo === "envio") return ["k-warn","clock",`${c} foi para fora da fábrica`];
  if (e.tipo === "conclusao" && e.x) return ["k-acc","checkc",`${c} voltou de fora`];
  if (e.tipo === "pecas") return ["k-ok","shirt",`${n} registrou ${e.de != null ? e.de + " de " + s.pecas : e.n} peças · ${c}`];
  if (e.tipo === "pausa") return ["k-warn","pause",`${n} pausou ${c} · ${esc((e.m||"pausa").toLowerCase())}`];
  if (e.tipo === "retomada") return ["k-ok","play",`${n} retomou ${c}`];
  if (e.tipo === "inicio") return ["k-ok","play",`${n} iniciou ${c}`];
  return ["k-acc","checkc",`${n} concluiu ${c}`];
}

/* ---------- Sacolas ---------- */
function vSacolas(){
  const dias = ui.sacPer === "todos" ? 9999 : +ui.sacPer, ini = hoje0() - (dias-1)*DAY;
  let ss = list("sacolas").filter(s => s.status !== "concluida" || (s.fim||0) >= ini);
  if (ui.sacStatus) ss = ss.filter(s => sacSit(s)[1] === ui.sacStatus);
  if (ui.sacEt) ss = ss.filter(s => nEtSt(s, ui.sacEt) > 0);
  // opções dos filtros saem das sacolas do período (antes de filtrar por pedido, modelo e cor)
  const base = ss;
  const opPed = [...new Set(base.map(s => s.pedidoId))].map(id => [id, S.pedidos[id] ? S.pedidos[id].numero : ""]).sort((a, b) => cmpNum(b[1], a[1]));
  const modOf = s => s.modelo || pedOf(s).modelo || pedOf(s).produto || "", corOf = s => s.cor || pedOf(s).cor || "";
  // as opções se encaixam: escolhido o pedido, só aparecem os modelos dele; escolhido o modelo, só as cores dele
  const uniqDe = (l, f, sel) => [...new Set(l.map(f).filter(Boolean).concat(sel ? [sel] : []))].sort((a, b) => String(a).localeCompare(String(b), "pt-BR", {numeric:true}));
  if (ui.sacPed) ss = ss.filter(s => s.pedidoId === ui.sacPed);
  const opMod = uniqDe(ss, modOf, ui.sacMod);
  if (ui.sacMod) ss = ss.filter(s => modOf(s) === ui.sacMod);
  const opCor = uniqDe(ss, corOf, ui.sacCor);
  if (ui.sacCor) ss = ss.filter(s => corOf(s) === ui.sacCor);
  const filtrando = ui.sacPed || ui.sacMod || ui.sacCor || ui.sacStatus || ui.sacEt || ui.sacBusca;
  const q = ui.sacBusca.trim().toLowerCase(); if (q) ss = ss.filter(s => (s.codigo + " " + cliOfSac(s) + " #" + pedOf(s).numero + " " + s.atividades.map(a => cName(a.costureira)).join(" ")).toLowerCase().includes(q));
  const ord = {andamento:0, pausada:1, fila:2, concluida:3};
  ss.sort((a,b) => (ord[a.status]-ord[b.status]) || (b.inicio||0) - (a.inicio||0) || a.codigo.localeCompare(b.codigo));
  const per = [["1","Hoje"],["7","Últimos 7 dias"],["30", dBRy(dayKey(hoje0()-29*DAY)) + " – " + dBRy(dayKey(now()))],["todos","Todo o período"]];
  // agrupa os pacotes pela sacola física (SC12): a sacola é a linha principal e os pacotes ficam dentro
  const gr = {}, ordemG = []; ss.forEach(s => { const k = s.pedidoId + "|" + (s.grupo || s.codigo); if (!gr[k]){ gr[k] = []; ordemG.push(k); } gr[k].push(s); });
  Object.values(gr).forEach(l => l.sort((a,b) => (a.pacote||0) - (b.pacote||0)));
  // mesma ordem do app das costureiras: sacolas abertas primeiro, na ordem de liberação dos pedidos (1º, 2º…), depois SC1, SC2…; as concluídas no fim
  const posLib = {}; liberadosHoje().forEach((p, i) => posLib[p.id] = i);
  const infoG = k => { const l = gr[k], s0 = l[0], fim = l.every(s => s.status === "concluida");
    const its = Array.isArray(pedOf(s0).itens) ? pedOf(s0).itens : [], ii = its.findIndex(it => it.id === s0.item);
    return {fim, pos: posLib[s0.pedidoId] != null ? posLib[s0.pedidoId] : 1000, quando: fim ? Math.max(...l.map(s => s.fim || 0)) : 0, num: pedOf(s0).numero, it: ii < 0 ? 0 : ii, sc: numSacola(s0)}; };
  ordemG.sort((a, b) => { const x = infoG(a), y = infoG(b);
    if (x.fim !== y.fim) return x.fim ? 1 : -1;
    if (x.fim) return y.quando - x.quando; // concluídas: a mais recente primeiro
    return x.pos - y.pos || cmpNum(x.num, y.num) || x.it - y.it || x.sc - y.sc || a.localeCompare(b, "pt-BR", {numeric:true}); });
  const resumoG = l => { const st = l.some(s => s.status === "andamento") ? "andamento" : l.some(s => s.status === "pausada") ? "pausada" : l.every(s => s.status === "concluida") ? "concluida" : "fila";
    const prog = l.reduce((a,s) => a + s.feitosOps, 0) / Math.max(1, l.reduce((a,s) => a + s.ops, 0)); return {st, prog, pecas:l.reduce((a,s) => a + s.pecas, 0), conc:l.filter(s => s.status === "concluida").length}; };
  const ST = {andamento:["ok","Em andamento"], pausada:["warn","Pausada"], concluida:["acc","Concluída"], fila:["idle","Na fila"]};
  return {title:"Sacolas e pacotes", sub:"Cada sacola é dividida em pacotes · toque num pacote para ver as etapas", body:`
  <section class="panel">
    <div class="row" style="margin-bottom:16px;align-items:flex-end">
      <label class="fld" style="flex:0 1 auto"><span>Período</span><span class="pick">${svg("cal")}<select id="f-sacper" aria-label="Período">${per.map(([k,l]) => `<option value="${k}" ${ui.sacPer===k?"selected":""}>${l}</option>`).join("")}</select></span></label>
      <label class="fld" style="flex:0 1 auto"><span>Status</span><span class="pick" style="padding-left:6px"><select id="f-sacst" aria-label="Status"><option value="">Todos</option>${["Em andamento","Pausada","Na fila","Concluída","Atrasada"].map(s => `<option ${ui.sacStatus===s?"selected":""}>${s}</option>`).join("")}</select></span></label>
      <label class="fld" style="flex:0 1 auto"><span>Etapas</span><span class="pick" style="padding-left:6px"><select id="f-sacet" aria-label="Status das etapas"><option value="">Todas</option>${ET_FIL.map(([k, l]) => `<option value="${k}" ${ui.sacEt===k?"selected":""}>${l}</option>`).join("")}</select></span></label>
      <label class="fld" style="flex:0 1 auto"><span>Pedido</span><span class="pick" style="padding-left:6px"><select id="f-sacped" aria-label="Pedido"><option value="">Todos</option>${opPed.map(([id, n]) => `<option value="${esc(id)}" ${ui.sacPed===id?"selected":""}>#${esc(n)}</option>`).join("")}</select></span></label>
      <label class="fld" style="flex:0 1 auto"><span>Modelo</span><span class="pick" style="padding-left:6px"><select id="f-sacmod" aria-label="Modelo"><option value="">Todos</option>${opMod.map(m => `<option ${ui.sacMod===m?"selected":""}>${esc(m)}</option>`).join("")}</select></span></label>
      <label class="fld" style="flex:0 1 auto"><span>Cor</span><span class="pick" style="padding-left:6px"><select id="f-saccor" aria-label="Cor"><option value="">Todas</option>${opCor.map(c => `<option ${ui.sacCor===c?"selected":""}>${esc(c)}</option>`).join("")}</select></span></label>
      ${filtrando ? `<button class="btn sm" data-limpasac style="align-self:flex-end">Limpar filtros</button>` : ""}
      <div class="search" style="flex:0 1 260px">${svg("search")}<input id="f-sacq" type="search" placeholder="Buscar sacola, pedido ou costureira..." value="${esc(ui.sacBusca)}" aria-label="Buscar sacola"></div>
      ${canWrite?`<button class="btn pri" data-act="nova-sacola" style="margin-left:auto">${svg("plus")} Nova sacola</button>`:""}</div>
    <div class="stack" style="gap:12px">${ordemG.slice(0, ui.sacLim).map(k => { const l = gr[k], s0 = l[0], p = pedOf(s0), r = resumoG(l), [sk, st] = ST[r.st];
      return `<div class="sacg"><div class="sacg-h"><span class="sacg-ic">${svg("bag")}</span><div style="min-width:0"><b>Sacola ${esc(s0.grupo || s0.codigo)}${canWrite ? ` <button class="pen" data-rensac="${esc(k)}" title="Mudar o nome da sacola" aria-label="Mudar o nome da sacola ${esc(s0.grupo || s0.codigo)}">${svg("edit")}</button>` : ""}</b><span class="muted">#${p.numero || "—"} · ${esc(cliOfSac(s0))} · ${esc(s0.modelo ? s0.modelo + (s0.cor ? " · " + s0.cor : "") : p.produto || "")} · ${r.pecas} peças${l.every(x => x.status === "concluida") ? ` · <b class="conc-em">${quandoConc(Math.max(...l.map(x => x.fim || 0)))}</b>` : ""}</span></div>
        <div class="prog" style="width:150px;margin-left:auto"><div class="bar"><i style="width:${Math.round(r.prog*100)}%"></i></div><span class="num">${Math.round(r.prog*100)}%</span></div>${pill(sk, st)}
        ${canWrite ? `<button class="btn sm" data-addpac="${esc(k)}" title="Pôr mais um pacote dentro desta sacola">${svg("plus")} Pacote</button>` : ""}<button class="btn sm out" data-etq="${esc(k)}" title="Imprimir etiquetas com QR code dos pacotes">${svg("file")} Etiquetas</button></div>
        <div class="sacg-p">${l.map(s => { const [k2, t2] = sacSit(s); return `<button class="pacb st-${s.status}" data-sac="${s.id}"><b>Pacote ${s.pacote || esc(s.codigo)}</b><span>${s.pecas} peças · ${s.nConc}/${s.nAtv} etapas${ui.sacEt ? ` · <b class="et-qt et-${ui.sacEt}">${nEtSt(s, ui.sacEt)} ${ET_ROT[ui.sacEt](nEtSt(s, ui.sacEt))}</b>` : ""}</span>${etapasMini(s)}<span class="pacb-s">${s.status === "concluida" ? `<span class="conc-em">${svg("check")} ${quandoConc(s.fim)}</span>` : s.costureiras.length ? esc(s.costureiras.map(first).join(", ")) : t2}</span></button>`; }).join("")}</div></div>`; }).join("")
      || '<div class="empty"><b>Nenhuma sacola no período</b>Crie um pedido em Pedidos e liberação: as sacolas e os pacotes são criados juntos.</div>'}</div>
    <div class="row" style="justify-content:space-between;align-items:center;margin-top:12px"><span class="muted" style="font-size:12px">Mostrando ${Math.min(ui.sacLim, ordemG.length)} de ${ordemG.length} ${plural(ordemG.length,"sacola","sacolas")} · ${ss.length} ${plural(ss.length,"pacote","pacotes")}</span>${ordemG.length > ui.sacLim ? `<button class="btn sm" data-maissac>Mostrar mais</button>` : ""}</div></section>`};
}
// filtro por status das etapas (Sacolas e pacotes e janela do pacote)
const etStKey = a => a.externa ? (a.status === "concluida" ? "concluida" : "fora") : a.status === "aguardando" ? "livre" : a.status;
const nEtSt = (s, k) => s.atividades.filter(a => etStKey(a) === k).length;
const ET_FIL = [["livre","Com etapa livre"],["andamento","Com etapa em andamento"],["pausada","Com etapa pausada"],["fora","Com etapa feita fora"],["concluida","Com etapa concluída"]];
const ET_ROT = {livre:n => n === 1 ? "livre" : "livres", andamento:() => "em andamento", pausada:n => n === 1 ? "pausada" : "pausadas", fora:() => "fora", concluida:n => n === 1 ? "concluída" : "concluídas"};
const ATV_ST = {livre:["acc","Livre"], andamento:["ok","Em andamento"], pausada:["warn","Pausada"], concluida:["acc","Concluída"], aguardando:["idle","Aguardando"]};
function etapasMini(s){
  const cor = {concluida:"var(--accent)", andamento:"var(--ok)", pausada:"var(--warn)", livre:"transparent", aguardando:"var(--wait)"};
  // a barrinha encolhe para caber no cartão, tenha o pacote 4 ou 25 etapas
  const n = s.atividades.length, muitas = n > 10;
  return `<span class="emini" title="${s.nConc} de ${s.nAtv} atividades concluídas"><span class="emini-b" style="gap:${muitas ? 2 : 3}px;max-width:${n * (muitas ? 14 : 19)}px">${s.atividades.map(a => `<i style="background:${cor[a.status]||"var(--wait)"};${a.status==="livre"?"box-shadow:inset 0 0 0 1.5px var(--accent-2)":""}"></i>`).join("")}</span><span class="num muted" style="font-size:11px;flex:none">${s.nConc}/${s.nAtv}</span></span>`;
}
// muda a quantidade de um pacote (mesmo começado): etapa concluída passa a contar a quantidade nova no dia em que foi concluída
function mudarQtdRaw(raw, n){
  const d = n - (raw.pecas || 0); raw.pecas = n; if (!d) return raw;
  atvsDe(raw).forEach(a => { if (a.status !== "concluida") return; const de = a.feitas || 0; if (de === n) return;
    a.hist = (a.hist || []).concat({t: a.fim || now(), tipo:"pecas", c:a.costureira || null, n:n - de, de:n, g:1, aj:1}); a.feitas = n; });
  return raw;
}
/* ---------- quantidade de peças do pedido = soma dos pacotes (depois de pôr/tirar pacote ou mudar a grade) ---------- */
async function recalcularPedido(pid){
  const p = S.pedidos[pid]; if (!p) return;
  const its = itensDe(p), ss = list("sacolas").filter(x => x.pedidoId === pid), varios = its.length > 1;
  const itens = Array.isArray(p.itens) && p.itens.length ? p.itens.map(i => Object.assign({}, i, {pecas: ss.filter(x => x.item === i.id || (!x.item && !varios)).reduce((a, x) => a + (x.pecas || 0), 0)})) : null;
  const pecas = ss.reduce((a, x) => a + (x.pecas || 0), 0), valor = itens ? itens.reduce((a, i) => a + (i.pecas || 0) * (i.preco || 0), 0) : null;
  if (pecas === p.pecas && (!itens || JSON.stringify(itens) === JSON.stringify(p.itens))) return;
  await patch("pedidos", pid, Object.assign({pecas}, itens ? {itens} : {}, valor ? {valor} : {}));
}
// pôr mais um pacote dentro de uma sacola que já existe (ex.: o fornecedor trouxe mais um pacote)
function modalAddPacote(pid, g, voltar){
  const ps = list("sacolas").filter(x => x.pedidoId === pid && (x.grupo || x.codigo) === g).sort((a, b) => (a.pacote || 0) - (b.pacote || 0));
  if (!ps.length) return; const ult = ps[ps.length - 1], n = Math.max(...ps.map(x => x.pacote || 1)) + 1;
  $("#modal").innerHTML = `<div class="scrim" data-close="1"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="ap-t" style="max-width:440px"><h3 id="ap-t">Pôr pacote na sacola ${esc(g)}</h3>
    <form id="f-ap"><p class="muted" style="margin:0 0 10px;font-size:13px">Pedido #${esc((S.pedidos[pid] || {}).numero)} · ${esc(ult.modelo || "")}${ult.cor ? " · " + esc(ult.cor) : ""}. Entra como <b>Pacote ${n}</b>, com as mesmas etapas dos outros pacotes.</p>
    <label class="fld"><span>Peças neste pacote</span><input id="ap-n" type="number" min="1" value="${ult.pecas || 1}" required></label>
    <p class="muted" style="margin:8px 0 0;font-size:12.5px">A quantidade do pedido aumenta junto. Aparece no app das costureiras na hora.</p>
    <div class="acts"><button type="button" class="btn" id="ap-x">Cancelar</button><button class="btn pri">Pôr pacote</button></div></form></div></div>`;
  $("#ap-x").addEventListener("click", () => voltar ? voltar() : closeModal());
  $("#f-ap").addEventListener("submit", async e => { e.preventDefault(); const q = Math.max(1, +$("#ap-n").value | 0), raw0 = S.sacolas[ult.id];
    const etapas = atvsDe(raw0).slice().sort((a, b) => (a.ordem || 0) - (b.ordem || 0)).map(a => Object.assign({nome:a.etapa}, a.final ? {final:true} : {}, a.externa && !a.final ? {externa:true} : {}));
    closeModal();
    await put("sacolas", uid(), novaSacola(pid, `${g}-P${n}`, q, {grupo:g, pacote:n, item:raw0.item, modelo:raw0.modelo, cor:raw0.cor, tipo:raw0.tipo, etapas}));
    await recalcularPedido(pid); auditarTxt(`Pôs o pacote ${n} (${q} peças) na sacola ${g} do pedido #${(S.pedidos[pid] || {}).numero}`);
    toast(`Pacote ${n} com ${q} peças posto na sacola ${g}. Imprima a etiqueta dele.`); if (voltar) voltar(); });
  bindClose();
}
/* ---------- canetinha: mudar nomes que o sistema dá sozinho (sacola SC12, número do pedido) ---------- */
function modalNome(titulo, rotulo, atual, ajuda, fn, voltar){
  $("#modal").innerHTML = `<div class="scrim" data-close="1"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="mn-t" style="max-width:440px"><h3 id="mn-t">${esc(titulo)}</h3>
    <form id="f-mn"><label class="fld"><span>${esc(rotulo)}</span><input id="mn-v" value="${esc(atual)}" maxlength="24" required autocomplete="off"></label>
    <p class="muted" style="margin:8px 0 0;font-size:12.5px">${ajuda}</p>
    <div class="acts"><button type="button" class="btn" id="mn-x">Cancelar</button><button class="btn pri">Salvar</button></div></form></div></div>`;
  const i = $("#mn-v"); i.focus(); i.select();
  $("#mn-x").addEventListener("click", () => voltar ? voltar() : closeModal());
  $("#f-mn").addEventListener("submit", async e => { e.preventDefault(); const v = i.value.trim().replace(/\s+/g, " "); if (!v) return; if (v === atual) return voltar ? voltar() : closeModal(); if (await fn(v) !== false){ if (voltar) voltar(); else closeModal(); } });
  bindClose();
}
function renomearSacola(pid, g, voltar){
  const ps = list("sacolas").filter(s => s.pedidoId === pid && (s.grupo || s.codigo) === g);
  if (!ps.length) return;
  modalNome(`Nome da sacola ${g}`, "Nome da sacola", g, "Pode repetir o nome usado em outro pedido; só não pode repetir dentro do mesmo pedido. Vale para todos os pacotes dela (ex.: “SC1-A” → pacotes SC1-A-P1, SC1-A-P2…). <b>Reimprima as etiquetas</b> depois de mudar.", async v => {
    const usado = list("sacolas").some(s => s.pedidoId === pid && (s.grupo || s.codigo) !== g && String(s.grupo || s.codigo).toLowerCase() === v.toLowerCase());
    if (usado){ toast(`Este pedido já tem uma sacola chamada ${v}. Escolha outro nome.`); return false; }
    for (const s of ps) await mudarSacola(s.id, raw => Object.assign(raw, {grupo:v, codigo: s.pacote ? `${v}-P${s.pacote}` : v}));
    auditarTxt(`Mudou o nome da sacola ${g} para ${v} (pedido #${(S.pedidos[pid] || {}).numero})`); toast(`Sacola agora se chama ${v}. Reimprima as etiquetas.`);
  }, voltar);
}
function renomearPedido(pid){
  const p = S.pedidos[pid]; if (!p) return;
  modalNome(`Número do pedido #${p.numero}`, "Número do pedido", String(p.numero), "Pode ter letras e números (ex.: 1003-A). Muda em todas as telas, no app e no link do cliente.", async v => {
    if (Object.keys(S.pedidos).some(id => id !== pid && String(S.pedidos[id].numero).toLowerCase() === v.toLowerCase())){ toast(`Já existe um pedido #${v}.`); return false; }
    await patch("pedidos", pid, {numero: /^\d+$/.test(v) ? +v : v}); auditarTxt(`Mudou o número do pedido #${p.numero} para #${v}`); toast(`Pedido agora é o #${v}.`);
  }, () => modalPedido(pid));
}
/* ---------- gestão: concluir etapas pelo painel, corrigir horários e etapas feitas fora da fábrica ---------- */
function ajustarFinalRaw(raw){
  const base = raw.atividades.filter(x => !x.final), ok = base.every(x => x.status === "concluida");
  raw.atividades.forEach(x => { if (x.status === "aguardando") x.status = "livre"; }); void ok;
  if (raw.atividades.length && raw.atividades.every(x => x.status === "concluida")){ if (!raw.fechada) raw.fechadaEm = Math.max(0, ...raw.atividades.map(x => x.fim || 0)); raw.fechada = true; }
  else { delete raw.fechada; delete raw.fechadaEm; }
  return raw;
}
// conclui uma etapa pela gestão: conta o pacote inteiro (as peças que faltavam entram agora)
function concluirAtvRaw(raw, a, cid, t){
  if (!a || a.status === "concluida") return false;
  const pecas = raw.pecas || 0, de = a.feitas || 0, c = a.externa ? null : (cid === undefined ? a.costureira : cid) || null;
  if (a.status === "pausada" && a.pausaInicio) a.pausaMs = (a.pausaMs || 0) + Math.max(0, t - a.pausaInicio);
  a.hist = (a.hist || []).slice(-148);
  if (!a.externa && pecas > de) a.hist.push({t, tipo:"pecas", c, n:pecas - de, de:pecas, g:1});
  Object.assign(a, {status:"concluida", costureira:c, inicio:a.inicio || (a.externa ? a.envio || t : t), fim:t, feitas:pecas, pausaInicio:null, pausaMotivo:null});
  if (!a.externa) a.porGestao = true;
  a.hist.push(Object.assign({t, tipo:"conclusao", c, n:pecas, g:1}, a.externa ? {x:1} : {}));
  return true;
}
// conclui todas as etapas abertas do pacote (as de costura primeiro, o acabamento por último)
function concluirTudoRaw(raw, cid, t){
  raw.atividades.filter(a => !a.final).forEach(a => concluirAtvRaw(raw, a, cid, t));
  ajustarFinalRaw(raw);
  raw.atividades.filter(a => a.final).forEach(a => concluirAtvRaw(raw, a, cid, t));
  return ajustarFinalRaw(raw);
}
const dtLocal = ms => { if (!ms) return ""; const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
// pergunta quem fez e roda a conclusão; volta para o pacote no fim
function modalQuemFez(sid, titulo, texto, padrao, fn){
  const cs = ativas();
  $("#modal").innerHTML = `<div class="scrim" data-close="1"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="qf-t"><h3 id="qf-t">${esc(titulo)}</h3><p style="margin:0 0 12px;color:var(--fg-2)">${esc(texto)}</p>
    <label class="fld"><span>Quem fez?</span><select id="qf-c"><option value="">Ninguém registrou · marcar pela gestão</option>${cs.map(c => `<option value="${c.id}" ${c.id === padrao ? "selected" : ""}>${esc(c.nome)}</option>`).join("")}</select></label>
    <p class="muted" style="margin:10px 0 0;font-size:12.5px">As peças do pacote contam na produção do dia e da costureira escolhida.</p>
    <div class="acts"><button class="btn" id="qf-x">Voltar</button><button class="btn ok" id="qf-ok">${svg("check")} Concluir</button></div></div></div>`;
  $("#qf-x").addEventListener("click", () => modalSacola(sid));
  $("#qf-ok").addEventListener("click", async () => { $("#qf-ok").disabled = true; const c = $("#qf-c").value || null; await fn(c); modalSacola(sid); });
  bindClose();
}
function modalHora(sid, aid){
  const s = list("sacolas").find(x => x.id === sid), a = s && s.atividades.find(x => x.id === aid); if (!a) return;
  const temFim = a.status === "concluida";
  $("#modal").innerHTML = `<div class="scrim" data-close="1"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="mh-t"><h3 id="mh-t">Corrigir horário · ${esc(a.etapa)}</h3>
    <p style="margin:0 0 12px;color:var(--fg-2)">${s.grupo ? `Sacola ${esc(s.grupo)} · Pacote ${s.pacote}` : esc(s.codigo)}${a.costureira ? " · " + esc(cName(a.costureira)) : ""}</p>
    <div class="row"><label class="fld"><span>Início</span><input id="mh-i" type="datetime-local" value="${dtLocal(a.inicio)}"></label>${temFim ? `<label class="fld"><span>Fim</span><input id="mh-f" type="datetime-local" value="${dtLocal(a.fim)}"></label>` : ""}</div>
    <p class="muted" style="margin:10px 0 0;font-size:12.5px">O horário antigo e quem mudou ficam no Histórico de alterações.</p>
    <div class="acts"><button class="btn" id="mh-x">Voltar</button><button class="btn pri" id="mh-ok">Salvar horário</button></div></div></div>`;
  $("#mh-x").addEventListener("click", () => modalSacola(sid));
  $("#mh-ok").addEventListener("click", async () => {
    const ni = new Date($("#mh-i").value).getTime(), nf = temFim ? new Date($("#mh-f").value).getTime() : null;
    if (!ni) return toast("Preencha o início.");
    if (ni > now() || (nf && nf > now() + 60000)) return toast("O horário não pode ser no futuro.");
    if (temFim && (!nf || nf <= ni)) return toast("O fim precisa ser depois do início.");
    const antes = `${dBR(dayKey(a.inicio || ni))} ${a.inicio ? hm(a.inicio) : "—"}${temFim ? " → " + hm(a.fim) : ""}`;
    const ok = await mudarSacola(sid, raw => { const x = raw.atividades.find(y => y.id === aid); if (!x) return raw;
      x.inicio = ni; if (temFim) x.fim = nf;
      const lim = temFim ? nf - ni : Math.max(0, now() - ni); if ((x.pausaMs || 0) > lim) x.pausaMs = 0;
      const h = x.hist || [], ini = h.find(e => e.tipo === "inicio"), con = h.filter(e => e.tipo === "conclusao").slice(-1)[0];
      if (ini) ini.t = ni; if (con && temFim) con.t = nf;
      h.forEach(e => { if (e.t < ni) e.t = ni; if (temFim && e.t > nf) e.t = nf; });
      if (raw.fechada) raw.fechadaEm = Math.max(0, ...raw.atividades.map(y => y.fim || 0));
      return raw; });
    if (ok){ auditarTxt(`Corrigiu o horário de ${a.etapa} (${s.codigo}): era ${antes}, ficou ${dBR(dayKey(ni))} ${hm(ni)}${temFim ? " → " + hm(nf) : ""}`); toast("Horário corrigido."); }
    modalSacola(sid); });
  bindClose();
}
async function enviarFora(sid, aid){
  const ok = await mudarSacola(sid, raw => { const a = raw.atividades.find(x => x.id === aid); if (a && a.externa && !a.envio && a.status !== "concluida"){ a.envio = now(); a.hist = (a.hist || []).concat({t:a.envio, tipo:"envio", c:null, g:1}); } return raw; });
  if (ok) toast("Marcado como enviado para fora."); modalSacola(sid);
}
async function voltouFora(sid, aid){
  const ok = await mudarSacola(sid, raw => { const a = raw.atividades.find(x => x.id === aid); if (a && a.externa){ if (!a.envio) a.envio = now(); concluirAtvRaw(raw, a, null, now()); } return ajustarFinalRaw(raw); });
  if (ok) toast("Voltou para a fábrica. As próximas etapas seguem."); modalSacola(sid);
}
// numera de novo as sacolas de um pedido: SC1, SC2… na ordem em que foram criadas
async function renumerarSacolas(pid){
  const ss = list("sacolas").filter(s => s.pedidoId === pid), grupos = [];
  const its = itensDe(S.pedidos[pid] || {}), iIt = s => { const i = its.findIndex(x => x.id && x.id === s.item); return i < 0 ? 0 : i; };
  // ordem: peça do pedido (na ordem em que foi cadastrada), depois o número que a sacola tinha
  ss.slice().sort((a, b) => iIt(a) - iIt(b) || numSacola(a) - numSacola(b) || String(a.grupo).localeCompare(String(b.grupo), "pt-BR", {numeric:true})).forEach(s => { const g = s.grupo || s.codigo; if (!grupos.includes(g)) grupos.push(g); });
  let n = 0;
  for (let i = 0; i < grupos.length; i++){ const novo = "SC" + (i + 1); if (grupos[i] === novo) continue;
    for (const s of ss.filter(x => (x.grupo || x.codigo) === grupos[i])){ await mudarSacola(s.id, raw => Object.assign(raw, {grupo:"~" + novo, codigo: s.pacote ? `~${novo}-P${s.pacote}` : "~" + novo})); n++; } }
  // segunda volta tira a marca provisória (evita juntar duas sacolas com o mesmo nome no meio da troca)
  for (const s of list("sacolas").filter(x => x.pedidoId === pid && String(x.grupo || "").startsWith("~"))) await mudarSacola(s.id, raw => Object.assign(raw, {grupo:raw.grupo.slice(1), codigo:String(raw.codigo).replace(/^~/, "")}));
  auditarTxt(`Numerou de novo as sacolas do pedido #${(S.pedidos[pid] || {}).numero} (SC1 a SC${grupos.length})`);
  toast(n ? `Sacolas numeradas de SC1 a SC${grupos.length}. Reimprima as etiquetas.` : "As sacolas já estavam em ordem.");
}
// traz para os pacotes de um pedido as etapas que o tipo tem hoje (as que faltam entram; a última do tipo vira o acabamento)
// só mexe em pacote que ainda não chegou no acabamento; etapas já feitas ficam como estão
async function sincronizarEtapas(pid, quieto){
  const p = S.pedidos[pid]; if (!p) return 0;
  const its = itensDe(p); let n = 0;
  for (const it of its){
    const tipoEts = etapasDoTipo(it.tipo); if (!tipoEts.length) continue;
    const ss = list("sacolas").filter(x => x.pedidoId === pid && (its.length < 2 || !x.item || x.item === it.id));
    for (const s of ss){
      const raw = S.sacolas[s.id], at = atvsDe(raw), fim = at.filter(a => a.final).slice(-1)[0];
      if (raw.fechada || (fim && fim.status !== "aguardando" && fim.status !== "livre")) continue;
      const nomes = new Set(at.map(a => String(a.etapa).toLowerCase())), faltam = tipoEts.filter(e => !nomes.has(e.nome.toLowerCase()));
      const fimTipo = tipoEts[tipoEts.length - 1].nome.toLowerCase();
      if (!faltam.length && fim && String(fim.etapa).toLowerCase() === fimTipo) continue;
      const ok = await mudarSacola(s.id, r => {
        const velhas = r.atividades.slice().sort((a, b) => (a.ordem || 0) - (b.ordem || 0)), usadas = new Set(), lst = [];
        tipoEts.forEach(e => { const v = velhas.find(a => !usadas.has(a) && String(a.etapa).toLowerCase() === e.nome.toLowerCase());
          if (v){ usadas.add(v); lst.push(v); }
          else lst.push(Object.assign({id:"t" + uid().slice(0, 6), etapa:e.nome, ordem:0, final:false, status:"livre", costureira:null, inicio:null, fim:null, pausaMs:0, pausaInicio:null, pausaMotivo:null, feitas:0, hist:[]}, e.externa && !e.final ? {externa:true} : {})); });
        const extras = velhas.filter(a => !usadas.has(a)); lst.splice(Math.max(0, lst.length - 1), 0, ...extras);
        lst.forEach((a, i) => { const ult = i === lst.length - 1; if (a.final && !ult && a.status === "aguardando") a.status = "livre"; a.final = ult; a.ordem = i + 1; });
        r.atividades = semRepetidas(lst.map(a => Object.assign({}, a))) || lst; return ajustarFinalRaw(r); });
      if (ok) n++;
    }
  }
  if (Array.isArray(p.itens) && p.itens.length) await patch("pedidos", pid, {itens: its.map(i => Object.assign({}, i, {etapas: etapasDoTipo(i.tipo).map(e => Object.assign({}, e))}))});
  if (n) auditarTxt(`Atualizou as etapas do pedido #${p.numero} pelo tipo (${n} ${plural(n, "pacote", "pacotes")})`);
  if (!quieto) toast(n ? `Etapas atualizadas em ${n} ${plural(n, "pacote", "pacotes")}. Já aparecem no app.` : "Os pacotes já estão com as etapas do tipo.");
  return n;
}
// conserto único: pedidos criados quando o sistema cortava em 15 etapas
async function repararCorte15(){
  for (const p of list("pedidos")){
    if (p.reparo15 || pedConcluido(p.id)) continue;
    const cortado = itensDe(p).some(it => { const et = Array.isArray(it.etapas) ? it.etapas : [], te = etapasDoTipo(it.tipo);
      return et.length === 15 && te.length > 15 && et.every((e, i) => String(e.nome).toLowerCase() === String(te[i].nome).toLowerCase()); });
    if (!cortado) continue;
    const n = await sincronizarEtapas(p.id, true); await patch("pedidos", p.id, {reparo15:true});
    if (n) toast(`Pedido #${p.numero}: as etapas que faltavam (finalização) foram acrescentadas em ${n} ${plural(n, "pacote", "pacotes")}.`);
  }
}
// pôr uma etapa nova num pedido que já está na produção: entra nos pacotes que ainda não chegaram no acabamento
async function porEtapaNoPedido(pid, itemId, nome, depoisDe, externa){
  const p = S.pedidos[pid]; if (!p) return;
  const ss = list("sacolas").filter(x => x.pedidoId === pid && (!itemId || !x.item || x.item === itemId));
  let n = 0, pulou = 0;
  for (const s of ss){
    const raw = S.sacolas[s.id], at = atvsDe(raw), fim = at.filter(a => a.final).slice(-1)[0];
    if (raw.fechada || (fim && fim.status !== "aguardando" && fim.status !== "livre")){ pulou++; continue; }
    const ok = await mudarSacola(s.id, r => { const lst = r.atividades.slice().sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
      const iFin = lst.findIndex(a => a.final), iDep = depoisDe ? lst.findIndex(a => !a.final && a.etapa === depoisDe) : -1;
      const pos = iDep >= 0 ? iDep + 1 : iFin >= 0 ? iFin : lst.length;
      lst.splice(pos, 0, Object.assign({id:"e" + uid().slice(0, 6), etapa:nome, ordem:0, final:false, status:"livre", costureira:null, inicio:null, fim:null, pausaMs:0, pausaInicio:null, pausaMotivo:null, feitas:0, hist:[]}, externa ? {externa:true} : {}));
      lst.forEach((a, i) => a.ordem = i + 1); r.atividades = lst; return ajustarFinalRaw(r); });
    if (ok) n++;
  }
  // o pedido guarda a etapa nova para as sacolas criadas depois
  const its = itensDe(p).map(i => { if (itemId && i.id !== itemId) return i; const et = (Array.isArray(i.etapas) && i.etapas.length ? i.etapas : etapasDoTipo(i.tipo)).map(e => Object.assign({}, e));
    const iFin = et.findIndex(e => e.final), iDep = depoisDe ? et.findIndex(e => !e.final && e.nome === depoisDe) : -1;
    et.splice(iDep >= 0 ? iDep + 1 : iFin >= 0 ? iFin : et.length, 0, Object.assign({nome, extra:true}, externa ? {externa:true} : {})); return Object.assign({}, i, {etapas:et}); });
  if (Array.isArray(p.itens) && p.itens.length) await patch("pedidos", pid, {itens:its});
  auditarTxt(`Pôs a etapa "${nome}"${externa ? " (feita fora)" : ""} no pedido #${p.numero}: ${n} ${plural(n, "pacote", "pacotes")}`);
  toast(`Etapa "${nome}" posta em ${n} ${plural(n, "pacote", "pacotes")}${pulou ? ` (${pulou} já no acabamento ou prontos ficaram como estavam)` : ""}. Já aparece no app.`);
}
/* ---------- grade (pacotes da sacola) → pedidos em aberto ----------
   Mudou a grade do tipo, do produto ou o padrão: as sacolas desses pedidos em que NINGUÉM começou nada são montadas de novo
   com a grade nova (mesmo total de peças). Sacola com qualquer etapa começada ou feita fica como está. O app atualiza sozinho. */
let filaGrade = Promise.resolve();
function sincronizarGrades(f){ const r = filaGrade.then(() => _sincGrades(f)); filaGrade = r.catch(() => {}); return r; }
async function _sincGrades(f){
  let pac = 0, sacs = 0; const peds = new Set();
  for (const p of list("pedidos")){
    if (pedConcluido(p.id)) continue;
    const its = itensDe(p), varios = its.length > 1, todas = list("sacolas").filter(x => x.pedidoId === p.id);
    for (const it of its){
      const m = modeloPorLabel(it.modelo), gm = m ? gradeDe(m).length : 0, gt = gradeDe(tipoPorId(it.tipo)).length;
      const vale = f.modelo ? (m && m.id === f.modelo) : f.tipo ? (it.tipo === f.tipo && !gm) : f.padrao ? (!gm && !gt && !(Array.isArray(it.plano) && it.plano.length)) : false; // sacolas montadas à mão no pedido não mudam com o padrão
      if (vale){ const r = await refazerItem(p, it, todas.filter(x => !it.id || x.item === it.id || (!x.item && !varios)), m); pac += r.pac; sacs += r.sacs; if (r.mudou) peds.add(p.id); }
    }
  }
  if (peds.size) auditarTxt(`Grade mudou: ${peds.size} ${plural(peds.size, "pedido ajustado", "pedidos ajustados")} (${sacs} ${plural(sacs, "sacola", "sacolas")} mexidas; pacotes já começados ou feitos ficaram como estavam)`);
  return {ped:peds.size, sacs, pac};
}
// (pacote concluído fica igual; pacote em andamento recebe a quantidade nova, mantendo tudo o que foi registrado)
// aplica a grade de agora numa peça do pedido, sacola por sacola: a sacola que estava na grade antiga passa para a grade nova
// (ex.: a grade ganhou um P7 de 7 peças → cada sacola ganha o P7 e o pedido ganha essas peças). Pacote começado ou feito fica igual,
// com tudo o que foi registrado; pacote que ninguém começou é reaproveitado (a etiqueta continua valendo). Sacola montada à mão, fora da grade, não muda.
async function refazerItem(p, it, sacs, m){
  const ge = gradeEfetiva(it.tipo, m), G = ge.grade || planoDivisao(S.config.pecasSacola || 49, S.config.pecasSacola || 49, DIV_PADRAO())[0] || [];
  if (!G.length || !sacs.length) return {pac:0, sacs:0, mudou:false};
  const fixo = x => { const raw = S.sacolas[x.id]; return !raw || !!raw.fechada || atvsDe(raw).every(a => a.status === "concluida"); };
  const comecou = x => { const raw = S.sacolas[x.id]; return !raw || !atvsDe(raw).every(naoComecada); };
  const grupos = {}; sacs.forEach(x => (grupos[x.grupo || x.codigo] = grupos[x.grupo || x.codigo] || []).push(x));
  const forma = g => grupos[g].slice().sort((a, b) => (a.pacote || 0) - (b.pacote || 0)).map(x => x.pecas);
  // a grade antiga: a que o pedido guardou; senão a forma mais comum das sacolas desta peça
  let velha = Array.isArray(it.grade) && it.grade.length ? it.grade.map(Number) : null;
  if (!velha){ const c = {}; Object.keys(grupos).forEach(g => { const k = JSON.stringify(forma(g)); c[k] = (c[k] || 0) + 1; }); velha = JSON.parse(Object.keys(c).sort((a, b) => c[b] - c[a])[0] || "[]"); }
  if (JSON.stringify(velha) === JSON.stringify(G)) return {pac:0, sacs:0, mudou:false};
  const ref = sacs.find(x => !fixo(x)) || sacs[0], raw0 = S.sacolas[ref.id];
  const etapas = atvsDe(raw0).slice().sort((a, b) => (a.ordem || 0) - (b.ordem || 0)).map(a => Object.assign({nome:a.etapa}, a.final ? {final:true} : {}, a.externa && !a.final ? {externa:true} : {}));
  const extra = {item:it.id || raw0.item || undefined, modelo:raw0.modelo || it.modelo, cor:raw0.cor || it.cor, tipo:it.tipo || raw0.tipo, etapas};
  const mexidas = new Set(); let pac = 0;
  for (const g of Object.keys(grupos)){
    if (JSON.stringify(forma(g)) !== JSON.stringify(velha)) continue; // sacola fora da grade antiga (montada à mão): não mexe
    if (grupos[g].every(fixo)) continue; // sacola já toda começada ou feita: fica como está
    const ps = grupos[g], porNum = {}; ps.forEach(x => porNum[x.pacote || 1] = x);
    const nSlots = Math.max(G.length, ...ps.map(x => x.pacote || 1));
    for (let k = 1; k <= nSlots; k++){
      const x = porNum[k], quer = k <= G.length ? G[k - 1] : 0;
      if (x && fixo(x)) continue;
      if (x && quer > 0 && x.pecas !== quer){ await mudarSacola(x.id, r => mudarQtdRaw(r, quer)); mexidas.add(g); pac++; }
      else if (x && quer <= 0 && !comecou(x)){ await del("sacolas", x.id); mexidas.add(g); }
      else if (!x && quer > 0){ await put("sacolas", uid(), novaSacola(p.id, `${g}-P${k}`, quer, Object.assign({grupo:g, pacote:k}, extra))); mexidas.add(g); pac++; }
    }
  }
  // o pedido guarda a grade nova e a quantidade passa a ser a soma dos pacotes
  if (Array.isArray(p.itens) && p.itens.length) await patch("pedidos", p.id, {itens: S.pedidos[p.id].itens.map(i => i.id === it.id ? Object.assign({}, i, {grade:G.slice()}) : i)});
  await recalcularPedido(p.id);
  return {pac, sacs:mexidas.size, mudou:mexidas.size > 0};
}
async function aposMudarGrade(f){
  const r = await sincronizarGrades(f);
  if (r.ped) toast(`Grade aplicada em ${r.ped} ${plural(r.ped, "pedido em aberto", "pedidos em aberto")}: ${r.sacs} ${plural(r.sacs, "sacola ajustada", "sacolas ajustadas")}. Pacotes já começados ou feitos ficaram como estavam. Já aparece no app. Reimprima as etiquetas das sacolas ajustadas.`);
  return r;
}
/* ---------- etapas do tipo de pedido → pedidos em aberto (o app das costureiras atualiza na hora) ----------
   Mudou as etapas de um tipo: os pacotes ainda não terminados desse tipo ficam iguais à lista nova.
   Nunca some trabalho: etapa já começada ou concluída fica; etapa posta só num pedido ("Pôr etapa neste pedido") fica;
   pedido com etapas escritas à mão na hora de criar não muda. Etapa nova só entra se o acabamento do pacote não começou. */
const nEt = x => String(x || "").trim().toLowerCase();
/* #12 aviso de etapa repetida: compara sem acento, maiúscula ou espaço a mais. Igual = bloqueia; parecida (uma contém a outra) = avisa e pergunta */
const chaveEt = x => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s*>\s*/g, ">").replace(/\s+/g, " ").trim();
function etapaParecida(nome, lista){ const k = chaveEt(nome); if (!k) return null; const ks = lista.map(chaveEt), i = ks.indexOf(k);
  if (i >= 0) return {igual:true, nome:lista[i], i};
  const j = k.length >= 4 ? ks.findIndex(x => x.length >= 4 && (x.includes(k) || k.includes(x))) : -1; return j >= 0 ? {igual:false, nome:lista[j], i:j} : null; }
const avisoEt = r => !r ? "" : r.igual ? `${svg("alert")} <span>Já existe a etapa <b>“${esc(r.nome)}”</b> (nº ${r.i + 1}). Não precisa pôr de novo.</span>` : `${svg("alert")} <span>Parecida com <b>“${esc(r.nome)}”</b> (nº ${r.i + 1}). Confira se não é a mesma etapa.</span>`;
const mostraAvisoEt = (el, r) => { if (!el) return; el.innerHTML = avisoEt(r); el.className = "et-av" + (r ? r.igual ? " bad" : " warn" : ""); };
// entre etapas repetidas, fica a que tem mais trabalho: concluída > em andamento/pausada > com peças ou início > livre (empate: a primeira)
const pesoAtv = a => a.status === "concluida" ? 4 : (a.status === "andamento" || a.status === "pausada") ? 3 : (a.inicio || a.feitas > 0 || a.envio) ? 2 : 1;
const melhorDe = cs => cs.reduce((m, a) => !m || pesoAtv(a) > pesoAtv(m) ? a : m, null);
// tira etapas repetidas (mesmo nome) que ninguém começou; etapa com trabalho nunca sai. A última fica sendo o acabamento.
function semRepetidas(lst0){
  const lst = lst0.slice().sort((a, b) => (a.ordem || 0) - (b.ordem || 0)), por = {};
  lst.forEach(a => (por[nEt(a.etapa)] = por[nEt(a.etapa)] || []).push(a));
  const fica = new Set(); Object.values(por).forEach(cs => { const m = melhorDe(cs); cs.forEach(a => { if (a === m || !naoComecada(a)) fica.add(a); }); });
  const out = lst.filter(a => fica.has(a)); if (out.length === lst.length) return null;
  const tinhaFim = lst.some(a => a.final);
  out.forEach((a, i) => { a.ordem = i + 1; if (tinhaFim) a.final = i === out.length - 1; if (a.final) delete a.externa; if (!a.final && a.status === "aguardando") a.status = "livre"; });
  return out;
}
async function repararRepetidas(){
  let n = 0;
  for (const s of list("sacolas")){ const raw = S.sacolas[s.id]; if (!raw) continue; const novo = semRepetidas(atvsDe(raw).map(a => Object.assign({}, a))); if (!novo) continue;
    if (await mudarSacola(s.id, r => { const x = semRepetidas(atvsDe(r).map(a => Object.assign({}, a))); if (x) r.atividades = x; return ajustarFinalRaw(r); })) n++; }
  if (n){ auditarTxt(`Tirou etapas repetidas de ${n} ${plural(n, "pacote", "pacotes")} (as com trabalho feito ficaram)`); toast(`Etapas repetidas tiradas de ${n} ${plural(n, "pacote", "pacotes")}. Nada que já foi feito se perdeu.`); }
}
const naoComecada = a => !a.inicio && !(a.feitas > 0) && !a.envio && (a.status === "livre" || a.status === "aguardando");
function atvsPeloTipo(lst0, N, extras, ren){
  const lst = lst0.slice().sort((a, b) => (a.ordem || 0) - (b.ordem || 0)).map(a => Object.assign({}, a));
  // etapa com o mesmo nome de uma etapa do tipo é a etapa do tipo (mesmo que tenha entrado por outro caminho): assim nunca se repete
  const nomesN = new Set(N.map(e => nEt(e.nome)));
  const propria = a => !nomesN.has(nEt(a.etapa)) && (/^e/.test(String(a.id)) || extras.has(nEt(a.etapa)));
  if (ren && nEt(ren.de) !== nEt(ren.para)) lst.forEach(a => { if (!propria(a) && nEt(a.etapa) === nEt(ren.de)) a.etapa = ren.para; });
  const par = new Map(), usada = new Set();
  N.forEach((e, i) => { const cs = lst.filter(a => !usada.has(a) && !propria(a) && nEt(a.etapa) === nEt(e.nome)); const a = melhorDe(cs); if (a){ usada.add(a); par.set(a, i); } });
  const fimVelho = lst.filter(a => a.final).slice(-1)[0], podeAdd = !fimVelho || naoComecada(fimVelho);
  const out = []; let ult = -1;
  lst.forEach(a => { if (par.has(a)){ ult = par.get(a); out.push([ult, a, true]); } else if (propria(a) || !naoComecada(a)) out.push([ult + .5, a, false]); });
  if (podeAdd) N.forEach((e, i) => { if (![...par.values()].includes(i)) out.push([i, {id:"t" + uid().slice(0, 6), etapa:e.nome, ordem:0, final:false, status:"livre", costureira:null, inicio:null, fim:null, pausaMs:0, pausaInicio:null, pausaMotivo:null, feitas:0, hist:[]}, true]); });
  out.sort((x, y) => x[0] - y[0]);
  const iFim = N.length - 1, temFim = out.some(([k, , m]) => m && k === iFim);
  return out.map(([k, a, m], j) => { a.ordem = j + 1;
    if (temFim) a.final = m && k === iFim;
    if (m && !a.final && naoComecada(a)){ if (N[k].externa) a.externa = true; else delete a.externa; }
    if (a.final) delete a.externa;
    if (!a.final && a.status === "aguardando") a.status = "livre";
    return a; });
}
async function sincronizarEtapasTipo(tipoId, N, O, ren){
  if (!Array.isArray(N) || !N.length) return {pac:0, ped:0};
  const nomes = new Set((O || N).concat(N).map(e => nEt(e.nome))); if (ren) nomes.add(nEt(ren.de));
  let pac = 0; const peds = new Set();
  for (const p of list("pedidos")){
    const ss = sacsDoPedido(p.id).filter(s => s.status !== "concluida"); if (!ss.length) continue;
    const its = itensDe(p), varios = its.length > 1; let itensNovos = null;
    for (let k = 0; k < its.length; k++){
      const it = its[k], doItem = ss.filter(s => !it.id || s.item === it.id || (!s.item && !varios));
      if (it.etapasProprias || !doItem.length || !doItem.some(s => tipoSac(s) === tipoId) || (it.tipo && it.tipo !== tipoId)) continue;
      const extras = new Set((it.etapas || []).filter(e => e.extra).map(e => nEt(e.nome)));
      doItem.forEach(s => s.atividades.forEach(a => { if (/^e/.test(String(a.id))) extras.add(nEt(a.etapa)); }));
      // etapa com nome que nunca foi do tipo = pedido montado à mão: não mexe
      if (!(it.etapas || []).every(e => e.extra || nomes.has(nEt(e.nome)) || extras.has(nEt(e.nome)))) continue;
      for (const s of doItem){
        const raw = S.sacolas[s.id]; if (!raw || raw.fechada) continue;
        const antes = JSON.stringify(atvsDe(raw).slice().sort((a, b) => (a.ordem || 0) - (b.ordem || 0)).map(a => [a.id, a.etapa, !!a.final, !!a.externa, a.status]));
        const dep0 = atvsPeloTipo(atvsDe(raw), N, extras, ren), depois = semRepetidas(dep0.map(a => Object.assign({}, a))) || dep0;
        if (antes === JSON.stringify(depois.map(a => [a.id, a.etapa, !!a.final, !!a.externa, a.status]))) continue;
        if (await mudarSacola(s.id, r => { const x = atvsPeloTipo(r.atividades, N, extras, ren); r.atividades = semRepetidas(x.map(a => Object.assign({}, a))) || x; return ajustarFinalRaw(r); })){ pac++; peds.add(p.id); }
      }
      if (Array.isArray(p.itens) && p.itens.length){
        const ex = (it.etapas || []).filter(e => e.extra), et = N.slice(0, -1).concat(ex, N.slice(-1)).map(e => Object.assign({}, e));
        if (JSON.stringify(et) !== JSON.stringify(it.etapas || [])){ itensNovos = itensNovos || its.map(x => Object.assign({}, x)); itensNovos[k].etapas = et; }
      }
    }
    if (itensNovos){ await patch("pedidos", p.id, {itens:itensNovos}); peds.add(p.id); }
  }
  if (pac) auditarTxt(`Etapas do tipo ${TIPO_NOME[tipoId] || tipoId} atualizadas em ${pac} ${plural(pac, "pacote", "pacotes")} em aberto`);
  return {pac, ped:peds.size};
}
const ATV_EXT = a => a.status === "concluida" ? ["acc", "Voltou"] : a.envio ? ["warn", "Fora da fábrica"] : ["idle", "Para enviar"];
function modalSacola(sid){
  const s = list("sacolas").find(x => x.id === sid); if (!s) return; const p = pedOf(s), [k,t] = sacSit(s);
  const IC = {concluida:"check", andamento:"play", pausada:"pause", livre:"scissors", aguardando:"lock"};
  const linhas = s.atividades.map(a => { const [ak,at] = a.externa ? ATV_EXT(a) : ATV_ST[a.status] || ["idle", a.status];
    const quem = a.externa ? `<span class="muted">Feita fora${a.envio ? " · enviada " + dBR(dayKey(a.envio)) + " " + hm(a.envio) : ""}</span>` : !a.costureira && a.status === "concluida" ? `<span class="muted">Marcada pela gestão</span>` : a.costureira ? `<span style="display:inline-flex;gap:6px;align-items:center">${avatar(a.costureira,20)}${esc(cName(a.costureira))}</span>` : `<span class="muted">${a.status==="aguardando" ? "Libera após as outras atividades" : "Ninguém ainda"}</span>`;
    return `<tr data-etst="${etStKey(a)}"><td><span style="display:inline-flex;gap:8px;align-items:center"><span class="ic sq k-${ak==="idle"?"idle":ak}" style="width:26px;height:26px">${svg(IC[a.status]||"clock")}</span><b style="font-weight:600">${esc(a.etapa)}</b>${a.externa ? ' <span class="pill warn" style="font-size:10px">fora</span>' : ""}</span></td><td>${quem}</td><td class="r num">${a.feitas||0}/${s.pecas}</td><td class="num">${a.inicio ? hmin(prodMs(a)) : "—"}</td><td>${pill(ak, a.status==="pausada" && a.pausaMotivo ? a.pausaMotivo : at)}</td>
      <td class="r"><span class="atv-acts">${!canWrite ? "" : a.externa ? (a.status === "concluida" ? "" : a.envio ? `<button class="btn sm ok" data-volta="${a.id}">Voltou</button>` : `<button class="btn sm" data-envia="${a.id}">Enviado</button>`)
        : `${a.status === "livre" || a.status === "andamento" || a.status === "pausada" ? `<button class="btn sm ok-o" data-atvok="${a.id}" title="Concluir esta etapa pela gestão">${svg("check")} Concluir</button>` : ""}${a.inicio ? `<button class="btn sm" data-hora="${a.id}" title="Corrigir início e fim">Corrigir horário</button>` : ""}${a.status === "andamento" || a.status === "pausada" || a.status === "concluida" ? `<button class="btn sm" data-libatv="${a.id}" title="Volta a atividade para livre e zera peças e tempo">Liberar</button>` : ""}`}</span></td></tr>`; }).join("");
  const abertas = s.atividades.some(a => a.status !== "concluida"), irmas = s.grupo ? list("sacolas").filter(x => x.pedidoId === s.pedidoId && x.grupo === s.grupo && x.status !== "concluida") : [];
  const tl = s.hist.slice().reverse().slice(0,40).map(h => `<div><span class="rg" style="border-color:${h.tipo==="pausa"?"var(--warn)":h.tipo==="conclusao"?"var(--ok)":"var(--accent)"}"></span><time class="num">${dayKey(h.t)===dayKey(now()) ? hm(h.t) : dBR(dayKey(h.t)) + " " + hm(h.t)}</time><span>${histTxt(h, s)}</span></div>`).join("");
  $("#modal").innerHTML = `<div class="scrim" data-close="1"><div class="modal wide" role="dialog" aria-modal="true" aria-labelledby="ms-t">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:4px"><h3 id="ms-t" style="margin:0">${s.grupo ? `Sacola ${esc(s.grupo)} · Pacote ${s.pacote}` : esc(s.codigo)}${canWrite ? ` <button class="pen" data-rensac1 title="Mudar o nome da sacola" aria-label="Mudar o nome da sacola">${svg("edit")}</button>` : ""}</h3>${pill(k,t)}</div>
    <p class="muted" style="margin:0 0 14px">Pedido #${p.numero} · ${esc(cliName(p.clienteId))} · ${esc(s.modelo ? s.modelo + (s.cor ? " · " + s.cor : "") : p.produto || "")}${(s.tipo || p.tipo) ? " · " + TIPO_NOME[s.tipo || p.tipo] : ""} · ${s.pecas} peças</p>
    <div class="kpis k4" style="margin-bottom:14px;gap:8px">${[["Atividades",`${s.nConc}/${s.nAtv}`],["Andamento",Math.round(s.prog*100) + "%"],["Tempo total",s.inicio?hmin(prodMs(s)):"—"],["Pausas",s.inicio?dur(pausaTot(s)):"—"]].map(([l,v]) => `<div class="kpi" style="background:var(--surface-2);border:0;padding:10px 12px"><div class="l">${l}</div><div class="v num" style="font-size:18px;margin-top:2px">${v}</div></div>`).join("")}</div>
    <div class="ph2" style="margin-bottom:8px">Atividades da sacola</div>
    <div class="et-chips" role="group" aria-label="Filtrar etapas por status">${[["", "Todas", s.atividades.length]].concat([["livre","Livres"],["andamento","Em andamento"],["pausada","Pausadas"],["fora","Fora"],["concluida","Concluídas"]].map(([k, l]) => [k, l, nEtSt(s, k)]).filter(x => x[2])).map(([k, l, n]) => `<button type="button" class="et-chip ${k === (nEtSt(s, ui.sacEt) ? ui.sacEt : "") ? "on" : ""}" data-etf="${k}">${l} <b>${n}</b></button>`).join("")}</div>
    <div class="tbl-wrap" style="margin-bottom:14px"><table><thead><tr><th>Atividade</th><th>Costureira</th><th class="r">Peças</th><th>Tempo</th><th>Status</th><th></th></tr></thead><tbody>${linhas}</tbody></table></div>
    ${canWrite && (abertas || irmas.length > 1) ? `<div class="conc-box">${svg("check")}<span>Pacote pronto e ninguém registrou no app? Conclua por aqui.</span>${abertas ? `<button class="btn ok" data-conc="pac">Concluir todas as etapas deste pacote</button>` : ""}${irmas.length > 1 || (irmas.length === 1 && !abertas) ? `<button class="btn ok-o" data-conc="sac">Concluir a sacola ${esc(s.grupo)} inteira (${irmas.length} ${plural(irmas.length, "pacote", "pacotes")})</button>` : ""}</div>` : ""}
    <div class="ph2" style="margin-bottom:10px">Registro de atividade</div><div class="tl" style="max-height:260px;overflow:auto">${tl || '<span class="muted">Nenhuma atividade começou ainda.</span>'}</div>
    ${canWrite ? ajustePacoteHTML(s) : ""}
    <div class="acts">${canWrite ? `<button class="btn bad" data-sa="del">${svg("trash")} Excluir pacote</button>` : ""}<button class="btn pri" data-close="1">Fechar</button></div></div></div>`;
  bindAjustePacote(s);
  const filtraEt = k => { $$("#modal [data-etf]").forEach(b => b.classList.toggle("on", b.dataset.etf === k)); $$("#modal tr[data-etst]").forEach(tr => tr.style.display = !k || tr.dataset.etst === k ? "" : "none"); };
  $$("#modal [data-etf]").forEach(b => b.addEventListener("click", () => filtraEt(b.dataset.etf))); if (ui.sacEt && nEtSt(s, ui.sacEt)) filtraEt(ui.sacEt);
  const rs1 = $("[data-rensac1]"); if (rs1) rs1.addEventListener("click", () => renomearSacola(s.pedidoId, s.grupo || s.codigo, () => modalSacola(sid)));
  $$("[data-envia]").forEach(b => b.addEventListener("click", () => enviarFora(sid, b.dataset.envia)));
  $$("[data-volta]").forEach(b => b.addEventListener("click", () => voltouFora(sid, b.dataset.volta)));
  $$("[data-hora]").forEach(b => b.addEventListener("click", () => modalHora(sid, b.dataset.hora)));
  $$("[data-atvok]").forEach(b => b.addEventListener("click", () => { const a = s.atividades.find(x => x.id === b.dataset.atvok);
    modalQuemFez(sid, `Concluir ${a.etapa}?`, `${s.grupo ? `Sacola ${s.grupo} · Pacote ${s.pacote}` : s.codigo} · ${s.pecas} peças.`, a.costureira, async c => {
      if (await mudarSacola(sid, raw => { concluirAtvRaw(raw, raw.atividades.find(x => x.id === a.id), c, now()); return ajustarFinalRaw(raw); })){ auditarTxt(`Concluiu ${a.etapa} de ${s.codigo} pela gestão`); toast(`${a.etapa} concluída.`); } }); }));
  $$("[data-conc]").forEach(b => b.addEventListener("click", () => { const sac = b.dataset.conc === "sac", alvo = sac ? list("sacolas").filter(x => x.pedidoId === s.pedidoId && x.grupo === s.grupo && x.status !== "concluida") : [s];
    const padrao = (s.atividades.find(a => a.costureira) || {}).costureira || null;
    modalQuemFez(sid, sac ? `Concluir a sacola ${s.grupo} inteira?` : "Concluir todas as etapas deste pacote?", `${alvo.length} ${plural(alvo.length, "pacote", "pacotes")}, ${alvo.reduce((n, x) => n + x.pecas, 0)} peças. As etapas que faltam ficam concluídas agora (as feitas fora contam como voltaram).`, padrao, async c => {
      let n = 0; for (const x of alvo) if (await mudarSacola(x.id, raw => concluirTudoRaw(raw, c, now()))) n++;
      auditarTxt(`Concluiu ${sac ? "a sacola " + s.grupo : "o pacote " + s.codigo} pela gestão (${n} ${plural(n, "pacote", "pacotes")})`); toast(`${n} ${plural(n, "pacote concluído", "pacotes concluídos")}.`); }); }));
  $$("[data-libatv]").forEach(b => b.addEventListener("click", () => { const a = s.atividades.find(x => x.id === b.dataset.libatv);
    confirmar("Liberar atividade?", `${a.etapa} da ${s.codigo} volta a ficar livre para qualquer costureira. As peças e o tempo registrados nela são zerados.`, "Liberar", async () => { if (await liberarAtividade(sid, a.id)) toast("Atividade liberada."); }); }));
  $$("[data-sa]").forEach(b => b.addEventListener("click", () => confirmar("Excluir pacote?", `${s.codigo} (${s.pecas} peças) e todos os registros dele serão apagados. O total do pedido diminui ${s.pecas} peças.`, "Excluir", async () => { await del("sacolas", sid); await somarNoPedido(s.pedidoId, s.item, -s.pecas); if (s.grupo) await renumerar(s.grupo, pacotesDoGrupo(s).map(x => x.id).filter(x => x !== sid)); }, true)));
  bindClose();
}
/* ---------- ajustar pacote que ainda não começou: mudar a quantidade, dividir em dois ou juntar com o próximo ---------- */
const naoComecou = s => s.atividades.every(a => !a.inicio && !(a.feitas > 0) && (a.status === "livre" || a.status === "aguardando"));
const pacotesDoGrupo = s => list("sacolas").filter(x => x.pedidoId === s.pedidoId && (x.grupo || x.codigo) === (s.grupo || s.codigo)).sort((a,b) => (a.pacote || 0) - (b.pacote || 0));
async function renumerar(grupo, ids){ for (let i = 0; i < ids.length; i++){ const r = S.sacolas[ids[i]]; if (r && (r.pacote !== i + 1 || r.codigo !== `${grupo}-P${i + 1}`)) await mudarSacola(ids[i], raw => Object.assign(raw, {pacote:i + 1, codigo:`${grupo}-P${i + 1}`})); } }
async function somarNoPedido(pid, item, delta){ const p = S.pedidos[pid]; if (!p || !delta) return;
  const itens = Array.isArray(p.itens) ? p.itens.map(i => i.id === item ? Object.assign({}, i, {pecas:(i.pecas || 0) + delta}) : i) : undefined;
  await patch("pedidos", pid, Object.assign({pecas:(p.pecas || 0) + delta}, itens ? {itens} : {})); }
function ajustePacoteHTML(s){
  if (!s.grupo) return "";
  if (s.status === "concluida") return "";
  if (!naoComecou(s)) return `<div class="ajp"><div class="ph2" style="margin-bottom:6px">Corrigir a quantidade <span class="muted" style="font-weight:400;font-size:12px">· pacote já começado</span></div>
    <div class="row" style="align-items:flex-end;gap:10px"><label class="fld" style="flex:0 1 150px"><span>Peças neste pacote</span><input id="ap-q" type="number" min="1" value="${s.pecas}"></label><button class="btn" data-ap="qtd">Salvar quantidade</button></div>
    <p class="muted" style="font-size:12px;margin:8px 0 0">O que já foi feito continua registrado. As etapas já concluídas passam a contar a quantidade nova, no dia em que foram concluídas. O total do pedido muda junto.</p></div>`;
  const gs = pacotesDoGrupo(s), i = gs.findIndex(x => x.id === s.id), prox = gs[i + 1] && naoComecou(gs[i + 1]) ? gs[i + 1] : null;
  return `<div class="ajp"><div class="ph2" style="margin-bottom:6px">Ajustar este pacote <span class="muted" style="font-weight:400;font-size:12px">· ainda ninguém começou</span></div>
    <div class="row" style="align-items:flex-end;gap:10px">
      <label class="fld" style="flex:0 1 150px"><span>Peças neste pacote</span><input id="ap-q" type="number" min="1" value="${s.pecas}"></label><button class="btn" data-ap="qtd">Salvar quantidade</button>
      <label class="fld" style="flex:0 1 170px"><span>Separar num pacote novo</span><input id="ap-d" type="number" min="1" max="${s.pecas - 1}" value="${Math.floor(s.pecas / 2) || 1}"></label><button class="btn" data-ap="div" ${s.pecas < 2 ? "disabled" : ""}>Dividir em dois</button>
      ${prox ? `<button class="btn" data-ap="juntar">Juntar com o Pacote ${prox.pacote} (${prox.pecas} peças)</button>` : ""}</div>
    <p class="muted" style="font-size:12px;margin:8px 0 0">Mudar a quantidade também muda o total do pedido. Ao dividir ou juntar, os pacotes da sacola são renumerados: reimprima as etiquetas desta sacola.</p></div>`;
}
function bindAjustePacote(s){
  $$("#modal [data-ap]").forEach(b => b.addEventListener("click", async () => { const a = b.dataset.ap, g = s.grupo; b.disabled = true;
    if (a !== "qtd" && !naoComecou(list("sacolas").find(x => x.id === s.id) || s)){ toast("Alguém acabou de começar este pacote. Não dá mais para dividir ou juntar."); return modalSacola(s.id); }
    if (a === "qtd"){ const n = Math.max(1, +$("#ap-q").value | 0), d = n - s.pecas; if (!d) return closeModal();
      await mudarSacola(s.id, raw => mudarQtdRaw(raw, n)); await recalcularPedido(s.pedidoId); auditarTxt(`Mudou a quantidade do pacote ${s.codigo} de ${s.pecas} para ${n} peças`); toast(`Pacote ${s.pacote} agora tem ${n} peças (${d > 0 ? "+" : ""}${d} no pedido).`); return modalSacola(s.id); }
    if (a === "div"){ const n2 = Math.max(1, Math.min(s.pecas - 1, +$("#ap-d").value | 0)), id = uid();
      await mudarSacola(s.id, raw => Object.assign(raw, {pecas:s.pecas - n2}));
      await put("sacolas", id, novaSacola(s.pedidoId, `${g}-P0`, n2, {tipo:s.tipo, grupo:g, pacote:(s.pacote || 0) + .5, item:s.item, modelo:s.modelo, cor:s.cor, etapas:s.atividades.map(x => ({nome:x.etapa, final:!!x.final}))}));
      const ids = pacotesDoGrupo(s).map(x => x.id).filter(x => x !== id); ids.splice(ids.indexOf(s.id) + 1, 0, id); await renumerar(g, ids);
      toast(`Pacote dividido: ${s.pecas - n2} + ${n2} peças.`); return modalSacola(s.id); }
    if (a === "juntar"){ const gs = pacotesDoGrupo(s), prox = gs[gs.findIndex(x => x.id === s.id) + 1]; if (!prox) return;
      await mudarSacola(s.id, raw => Object.assign(raw, {pecas:s.pecas + prox.pecas})); await del("sacolas", prox.id);
      await renumerar(g, pacotesDoGrupo(s).map(x => x.id).filter(x => x !== prox.id)); toast(`Pacotes juntados: agora ${s.pecas + prox.pecas} peças.`); return modalSacola(s.id); } }));
}
function histTxt(h, s){
  const et = h.etapa ? `<b style="font-weight:600">${esc(h.etapa)}</b> · ` : "";
  if (h.tipo === "envio") return `${et}enviada para fora da fábrica`;
  if (h.tipo === "conclusao" && h.x) return `${et}voltou de fora`;
  if (h.tipo === "conclusao" && !h.c && h.g) return `${et}concluída pela gestão`;
  if (h.tipo === "inicio") return `${et}início · ${esc(first(h.c))}`;
  if (h.tipo === "pausa") return `${et}pausa (${esc((h.m||"").toLowerCase())}) · ${esc(first(h.c))}`;
  if (h.tipo === "retomada") return `${et}retomada · ${esc(first(h.c))}`;
  if (h.tipo === "pecas") return `${et}${h.n > 0 ? "+" : ""}${h.n} ${plural(Math.abs(h.n),"peça","peças")}${h.de != null ? ` · ${h.de} de ${s.pecas}` : ""}`;
  return `${et}concluída · ${esc(first(h.c))}`;
}

/* ---------- Cronograma ---------- */
function semanaDias(){ const d = new Date(); d.setHours(0,0,0,0); const seg = d.getTime() - ((d.getDay()+6)%7)*DAY + ui.semana*7*DAY; return [0,1,2,3,4,5,6].map(i => seg + i*DAY); }
function vCrono(){
  const ev = eventos().filter(e => e.tipo === "pecas"), sem = semanaDias(), hojeT = hoje0();
  // sábado e domingo aparecem se forem dia de trabalho nas Configurações ou se teve produção nesse dia
  const dias = sem.filter((d, i) => i < diasSemanaCfg() || ev.some(e => e.t >= d && e.t < d + DAY)), nomesD = ["Seg","Ter","Qua","Qui","Sex","Sáb","Dom"].filter((_, i) => i < diasSemanaCfg() || dias.includes(sem[i])), fimSem = sem[6] + DAY;
  const peds = list("pedidos").filter(p => (p.criado||0) < fimSem && (!pedConcluido(p.id) || pedFim(p.id) >= dias[0])).sort((a,b) => cmpNum(b.numero, a.numero));
  const cellOf = (p, dia) => {
    if (dia > hojeT) return `<span class="cell none">—</span>`;
    const fimDia = dia + DAY, tot = sacsDoPedido(p.id).reduce((a,s) => a + s.ops, 0) || p.pecas;
    if (p.criado && fimDia < p.criado) return `<span class="cell none">—</span>`;
    const feito = ev.filter(e => e.sac.pedidoId === p.id && e.t < fimDia).reduce((a,e) => a + e.n, 0), pct = Math.min(100, Math.round(feito/tot*100));
    const ent = new Date(p.entrega + "T23:59:59").getTime(), plan = Math.min(100, Math.max(0, (fimDia - p.criado) / Math.max(DAY, ent - p.criado) * 100));
    const k = pct >= 100 ? "acc" : (dia > ent) ? "bad" : pct >= plan - 8 ? "ok" : pct >= plan - 25 ? "warn" : "bad";
    return `<span class="cell ${k}">${pct}%</span>`;
  };
  const fmt = t => dBRy(dayKey(t));
  return {title:"Pedidos e liberação do dia", mtitle:"Pedidos", sub:"Planejamento e acompanhamento dos pedidos", body:`${painelLiberados()}${painelCapacidade()}
  <section class="panel">
    <div class="row" style="margin-bottom:16px;align-items:flex-end">
      <label class="fld" style="flex:0 1 auto"><span>Período</span><span class="pick" style="padding-left:6px"><select id="f-sem" aria-label="Semana">${[[-2,"Semana retrasada"],[-1,"Semana passada"],[0,"Semana"],[1,"Próxima semana"]].map(([k,l]) => `<option value="${k}" ${ui.semana===k?"selected":""}>${l}</option>`).join("")}</select></span></label>
      <span class="pick" style="padding:8px 12px">${svg("cal")}${fmt(dias[0])} – ${fmt(dias[0] + 6*DAY)}</span>
      ${canWrite?`<button class="btn pri" data-act="novo-pedido" style="margin-left:auto">${svg("plus")} Novo pedido</button>`:""}</div>
    <div class="tbl-wrap"><table><thead><tr><th>Pedido</th><th>Cliente</th>${nomesD.map((l,i) => `<th class="c" ${dias[i]===hojeT?'style="color:var(--accent)"':""}>${l}</th>`).join("")}<th>Entrega</th><th>Previsão</th></tr></thead><tbody>
    ${peds.map(p => `<tr class="click" data-ped="${p.id}"><td class="num"><b>#${p.numero}</b>${estaLiberado(p) && !pedConcluido(p.id) ? ' <span class="pill ok" style="font-size:10.5px">No app</span>' : ""}</td><td class="nw">${esc(cliName(p.clienteId))}</td>${dias.map(d => `<td class="c">${cellOf(p, d)}</td>`).join("")}<td class="num">${dBR(p.entrega)}</td><td>${pedConcluido(p.id) ? pill("acc","Concluído") : prevPill(p.id)}</td></tr>`).join("") || '<tr><td colspan="9" class="muted">Nenhum pedido nesta semana.</td></tr>'}
    </tbody></table></div>
    <div class="legend" style="margin-top:14px;color:var(--fg-3);font-weight:400"><span><i style="background:var(--ok)"></i>No ritmo</span><span><i style="background:var(--warn)"></i>Pouco atrás</span><span><i style="background:var(--bad)"></i>Atrasado</span><span><i style="background:var(--accent)"></i>Concluído</span><span>Cada dia mostra quanto do pedido já estava produzido.</span></div></section>`};
}
function modalPedido(pid){
  const p = S.pedidos[pid]; if (!p) return; const ss = sacsDoPedido(pid), pr = Math.round(pedProg(pid)*100), [k,t,ic] = pedSit(Object.assign({id:pid},p));
  $("#modal").innerHTML = `<div class="scrim" data-close="1"><div class="modal wide" role="dialog" aria-modal="true" aria-labelledby="mp-t">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:4px"><h3 id="mp-t" style="margin:0">Pedido #${esc(p.numero)}${canWrite ? ` <button class="pen" data-renped title="Mudar o número do pedido" aria-label="Mudar o número do pedido">${svg("edit")}</button>` : ""}</h3>${pill(k,t,ic)}</div>
    <p class="muted" style="margin:0 0 14px">${esc(cliName(p.clienteId))} · ${esc(prodCurto(p))} · ${p.pecas} peças · entrega ${dBRy(p.entrega)}</p>
    ${itensDe(p).length > 1 ? `<div class="ped-its">${itensDe(p).map(i => `<div><b>${esc(itemLabel(i))}</b> ${pill("acc", TIPO_NOME[i.tipo] || i.tipo)}<span class="muted"> · ${i.pecas} peças · ${(i.etapas || etapasDoTipo(i.tipo)).map(e => e.nome).join(" → ")}</span></div>`).join("")}</div>` : ""}
    ${canWrite && !pedConcluido(pid) ? `<div class="lib-box ${estaLiberado(p) ? "on" : ""}">${svg("phone")}<span>${estaLiberado(p) ? `<b>Liberado para produção</b> · ${p.ordemDia || 1}º na ordem do app · fica até terminar` : agendado(p) ? `<b>Agendado:</b> entra no app das costureiras em ${dBR(p.liberarEm)}.` : "<b>Não liberado.</b> As costureiras não veem este pedido no app."}</span><button class="btn sm ${estaLiberado(p) ? "" : "pri"}" data-pa="lib">${estaLiberado(p) ? "Tirar da produção" : "Liberar para produção"}</button></div>` : ""}
    ${canWrite && !pedConcluido(pid) ? (() => { const its = itensDe(p), it0 = its[0], ets = (Array.isArray(it0.etapas) && it0.etapas.length ? it0.etapas : etapasDoTipo(it0.tipo)).filter(e => !e.final);
      return `<details class="pe-box"><summary>${svg("plus")} Pôr etapa neste pedido <span class="muted">· entra nos pacotes que ainda não terminaram e aparece no app na hora</span></summary>
      <form id="f-pe" class="row" style="margin-top:12px;align-items:flex-end">
        ${its.length > 1 ? `<label class="fld" style="flex:0 1 220px"><span>Peça</span><select id="pe-it">${its.map(i => `<option value="${esc(i.id || "")}">${esc(itemLabel(i))}</option>`).join("")}</select></label>` : ""}
        <label class="fld"><span>Nome da etapa</span><input id="pe-n" required placeholder="Ex.: Pregar elástico" autocomplete="off"></label>
        <label class="fld" style="flex:0 1 240px"><span>Onde entra</span><select id="pe-pos"><option value="">Antes do acabamento</option>${ets.map(e => `<option value="${esc(e.nome)}">Depois de “${esc(e.nome)}”</option>`).join("")}</select></label>
        <label class="fld" style="flex:0 1 170px"><span>Onde é feita</span><select id="pe-ext"><option value="">Na fábrica</option><option value="1">Feita fora</option></select></label>
        <button class="btn pri">Pôr nos pacotes</button></form><div id="pe-av" class="et-av" role="status" aria-live="polite"></div>
      <div class="row" style="margin-top:12px;align-items:center;gap:10px;border-top:1px dashed var(--line);padding-top:12px"><span class="muted" style="flex:1 1 260px;font-size:12.5px">Mudou as etapas no tipo depois de criar este pedido? Traga as etapas do tipo para os pacotes que ainda não chegaram no acabamento.</span><button type="button" class="btn" data-syncet>Atualizar etapas pelo tipo</button></div>
      <div class="row" style="margin-top:12px;align-items:center;gap:10px;border-top:1px dashed var(--line);padding-top:12px"><span class="muted" style="flex:1 1 260px;font-size:12.5px">Sacolas com números fora de ordem (ex.: SC9, SC11)? Numere de novo a partir do SC1.</span><button type="button" class="btn" data-renum>Numerar sacolas SC1, SC2…</button></div></details>`; })() : ""}
    <div class="prog" style="margin-bottom:${previsoes()[pid] ? 6 : 14}px"><div class="bar ${k==="bad"?"bad":k==="warn"?"warn":""}"><i style="width:${pr}%"></i></div><span class="num">${pr}%</span></div>
    ${(pv => pv ? `<p class="prev-l ${pv.risco ? "bad" : ""}">${svg("clock")} Previsão de término: <b>${dBRy(pv.prev)}</b> · ${prevTxt(pv)} · faltam ~${hmin(pv.min*60000)} de costura</p>` : "")(previsoes()[pid])}
    <div class="tbl-wrap"><table><thead><tr><th>Sacola</th><th class="r">Peças</th><th>Atividades</th><th>Agora com</th><th>Status</th><th>Tempo</th></tr></thead><tbody>${ss.map(s => { const [sk,st] = sacSit(s); return `<tr class="click" data-sac="${s.id}"><td><b>${esc(s.codigo)}</b>${itensDe(p).length > 1 && s.modelo ? `<br><span class="muted" style="font-size:12px">${esc(s.modelo + (s.cor ? " · " + s.cor : ""))}</span>` : ""}</td><td class="r num">${s.pecas}</td><td>${etapasMini(s)}</td><td>${s.costureiras.length ? esc(s.costureiras.map(first).join(", ")) : '<span class="muted">—</span>'}</td><td>${pill(sk,st)}</td><td class="num">${s.inicio?hmin(prodMs(s)):"—"}</td></tr>`; }).join("")}</tbody></table></div>
    ${canWrite ? `<form id="f-ped-ent" class="row" style="margin-top:14px"><label class="fld"><span>Data de entrega</span><input id="pe-ent" type="date" value="${p.entrega}"></label><label class="fld"><span>Grupo semanal</span><select id="pe-sem">${(() => { const ks = new Set([semanaDe(p)]); for (let w = -4; w <= 8; w++) ks.add(segDe(dayKey(new Date(semanaDe(p) + "T12:00:00").getTime() + w*7*DAY))); return [...ks].sort().map(k => `<option value="${k}" ${k===semanaDe(p)?"selected":""}>${semLabel(k)}</option>`).join(""); })()}</select></label><button class="btn">Salvar</button><button type="button" class="btn" data-pa="sac">${svg("plus")} Adicionar sacola</button><button type="button" class="btn" data-pa="etq">${svg("file")} Etiquetas QR</button><button type="button" class="btn" data-pa="cli">${svg("eye")} Link para o cliente</button><button type="button" class="btn bad" data-pa="del">${svg("trash")} Excluir pedido</button></form>` : ""}
    <div class="acts"><button class="btn pri" data-close="1">Fechar</button></div></div></div>`;
  bindRowsIn($("#modal"));
  const rn = $("[data-renum]"); if (rn) rn.addEventListener("click", () => confirmar("Numerar as sacolas de novo?", "As sacolas deste pedido passam a se chamar SC1, SC2, SC3… na ordem em que foram criadas. Depois reimprima as etiquetas.", "Numerar", async () => { await renumerarSacolas(pid); modalPedido(pid); }));
  const se = $("[data-syncet]"); if (se) se.addEventListener("click", () => confirmar("Atualizar as etapas pelo tipo?", "As etapas que o tipo tem hoje entram nos pacotes deste pedido que ainda não chegaram no acabamento. O que já foi feito continua salvo.", "Atualizar", async () => { await sincronizarEtapas(pid); modalPedido(pid); }));
  const rp = $("[data-renped]"); if (rp) rp.addEventListener("click", () => renomearPedido(pid));
  const fpe = $("#f-pe"); if (fpe){
    const itSel = $("#pe-it"); if (itSel) itSel.addEventListener("change", () => { const it = itensDe(p).find(i => (i.id || "") === itSel.value) || itensDe(p)[0], ets = (Array.isArray(it.etapas) && it.etapas.length ? it.etapas : etapasDoTipo(it.tipo)).filter(e => !e.final);
      $("#pe-pos").innerHTML = `<option value="">Antes do acabamento</option>` + ets.map(e => `<option value="${esc(e.nome)}">Depois de “${esc(e.nome)}”</option>`).join(""); });
    // etapas que a peça já tem: as do pedido + as que já estão nos pacotes dela
    const nomesPe = () => { const iid = itSel ? itSel.value || null : null, it = itensDe(p).find(i => (i.id || "") === (iid || "")) || itensDe(p)[0], out = [];
      const push = n => { if (n && !out.some(o => chaveEt(o) === chaveEt(n))) out.push(n); };
      (Array.isArray(it.etapas) && it.etapas.length ? it.etapas : etapasDoTipo(it.tipo)).forEach(e => push(e.nome));
      list("sacolas").filter(x => x.pedidoId === pid && (!iid || !x.item || x.item === iid)).forEach(x => x.atividades.forEach(a => push(a.etapa))); return out; };
    const avPe = () => mostraAvisoEt($("#pe-av"), etapaParecida($("#pe-n").value, nomesPe()));
    $("#pe-n").addEventListener("input", avPe); if (itSel) itSel.addEventListener("change", avPe);
    fpe.addEventListener("submit", e => { e.preventDefault(); const nome = $("#pe-n").value.trim(); if (!nome) return;
      const itemId = itSel ? itSel.value || null : null, dep = $("#pe-pos").value || null, ext = !!$("#pe-ext").value, r = etapaParecida(nome, nomesPe());
      if (r && r.igual){ avPe(); return toast(`A etapa "${r.nome}" já existe neste pedido. Não precisa pôr de novo.`); }
      confirmar(r ? "Etapa parecida. Pôr mesmo assim?" : "Pôr a etapa no pedido?", `${r ? `Atenção: "${nome}" é parecida com a etapa "${r.nome}", que já existe neste pedido. Se for a mesma, cancele. ` : ""}"${nome}"${ext ? " (feita fora)" : ""} entra ${dep ? "depois de " + dep : "antes do acabamento"} em todos os pacotes deste pedido que ainda não chegaram no acabamento. As costureiras já veem no app.`, "Pôr nos pacotes", async () => { await porEtapaNoPedido(pid, itemId, nome, dep, ext); modalPedido(pid); }); }); }
  const f = $("#f-ped-ent"); if (f) f.addEventListener("submit", e => { e.preventDefault(); patch("pedidos", pid, {entrega:$("#pe-ent").value, semana:$("#pe-sem").value}); toast("Pedido atualizado."); closeModal(); });
  $$("[data-pa]").forEach(b => b.addEventListener("click", async () => { if (b.dataset.pa === "lib"){ if (estaLiberado(p)) await tirarPedido(pid); else await liberarPedido(pid); toast(estaLiberado(S.pedidos[pid]) ? `Pedido #${p.numero} liberado para produção.` : `Pedido #${p.numero} tirado da produção.`); return modalPedido(pid); }
    if (b.dataset.pa === "cli") return modalLinkCliente(pid);
    if (b.dataset.pa === "etq") return etiquetas(ss.filter(s => s.status !== "concluida").sort((a,b) => (a.grupo||"").localeCompare(b.grupo||"", "pt-BR", {numeric:true}) || (a.pacote||0) - (b.pacote||0)), "Etiquetas do pedido #" + p.numero);
    if (b.dataset.pa === "sac") modalNovaSacola(pid); else confirmar("Excluir pedido?", `O pedido #${p.numero} e as ${ss.length} sacolas dele serão apagados.`, "Excluir pedido", async () => { for (const s of ss) await del("sacolas", s.id); await del("pedidos", pid); }, true); }));
  bindClose();
}
/* ---------- link de acompanhamento para o cliente (sem login, só o andamento) ---------- */
const linkCliente = p => p.linkCliente ? location.origin + "/acompanhar?t=" + p.linkCliente : "";
async function modalLinkCliente(pid){
  let p = S.pedidos[pid]; if (!p) return;
  if (!p.linkCliente){ if (!canWrite) return toast("Seu acesso é só de leitura."); const a = new Uint8Array(16); crypto.getRandomValues(a); await patch("pedidos", pid, {linkCliente:Array.from(a, b => b.toString(36).padStart(2, "0")).join("").slice(0, 24)}); p = S.pedidos[pid]; }
  const L = linkCliente(p), c = S.clientes[p.clienteId] || {}, tel = (c.telefone || "").replace(/\D/g, ""), num = tel ? (tel.length <= 11 ? "55" + tel : tel) : "";
  const msg = `Olá! Acompanhe a produção do seu pedido #${p.numero} na ${empNome()} por este link, atualizado em tempo real: ${L}`;
  $("#modal").innerHTML = `<div class="scrim" data-close="1"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="lc-t"><h3 id="lc-t">Link de acompanhamento · Pedido #${p.numero}</h3>
    <p class="muted" style="margin:0 0 12px">O cliente vê só o andamento do pedido (peças prontas e etapas), sem valores e sem nomes das costureiras.</p>
    <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap"><div style="width:120px;flex:none">${QR.svg(L, {borda:1, tam:120})}</div>
      <label class="fld" style="flex:1;min-width:200px"><span>Link</span><input id="lc-url" readonly value="${esc(L)}" style="font-size:12.5px"></label></div>
    <div class="acts" style="flex-wrap:wrap"><button class="btn bad sm" data-lc="off">Desativar link</button><button class="btn" data-lc="copiar">${svg("copy")} Copiar</button><a class="btn" href="${esc(L)}" target="_blank" rel="noopener">${svg("eye")} Ver como o cliente</a><button class="btn pri" data-lc="zap">Enviar no WhatsApp</button></div></div></div>`;
  $$("[data-lc]").forEach(b => b.addEventListener("click", async () => { const a = b.dataset.lc;
    if (a === "copiar"){ const i = $("#lc-url"); (navigator.clipboard ? navigator.clipboard.writeText(i.value) : Promise.reject()).then(() => toast("Link copiado."), () => { i.select(); toast("Selecione e copie o link."); }); }
    if (a === "zap") window.open(`https://wa.me/${num}?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
    if (a === "off"){ await patch("pedidos", pid, {linkCliente:null}); closeModal(); toast("Link desativado. O endereço antigo não abre mais."); } }));
  bindClose();
}
async function clientePorNome(nome, extra){
  const c = list("clientes").find(c => c.nome.trim().toLowerCase() === nome.trim().toLowerCase());
  if (c) return c.id;
  const id = uid(); await put("clientes", id, Object.assign({nome:nome.trim(), contato:"", telefone:"", cidade:"", criado:now()}, extra || {})); return id;
}
// um pedido pode ter várias peças (ex.: vestido + blusa); cada peça tem modelo, tipo, cor, quantidade, divisão e as próprias atividades
async function criarPedido(o){
  const pid = uid();
  const itens = (o.itens && o.itens.length ? o.itens : [{modelo:o.modelo || o.produto, tipo:o.tipo || tipoDe(o.produto), cor:o.cor || "", pecas:o.pecas, porSacola:o.porSacola, porPacote:o.porPacote, etapas:o.etapas}])
    .map((i, x) => Object.assign({id:"i" + (x + 1), modelo:i.modelo, tipo:i.tipo || tipoDe(i.modelo), cor:i.cor || "", pecas:+i.pecas, porSacola:+i.porSacola || S.config.pecasSacola || 49, porPacote:+i.porPacote || null, divisao:i.divisao || null, plano:Array.isArray(i.plano) ? i.plano : null,
      etapas:Array.isArray(i.etapas) && i.etapas.length ? i.etapas : etapasDoTipo(i.tipo || tipoDe(i.modelo)), preco:+i.preco || 0}, Array.isArray(i.grade) && i.grade.length ? {grade:i.grade.slice()} : {}, i.etapasProprias ? {etapasProprias:true} : {}));
  const f = itens[0], pecas = itens.reduce((a, i) => a + i.pecas, 0);
  const tot = itens.reduce((a, i) => a + i.pecas * (i.preco || 0), 0);
  await put("pedidos", pid, {numero:o.numero || nextNum("pedidos","numero",1000), clienteId:o.clienteId, produto:o.produto || resumoItens(itens), modelo:f.modelo, cor:f.cor, tipo:f.tipo, itens, pecas, entrega:o.entrega,
    semana:o.semana || segDe(o.entrega), criado:now(), orcamentoId:o.orcamentoId || null, valor:tot || o.valor || null});
  for (const i of itens) await criarSacolas(pid, i.pecas, i.porSacola, i.porPacote, i.tipo, {item:i.id, modelo:i.modelo, cor:i.cor, etapas:i.etapas, plano:i.plano, divisao:i.divisao});
  return pid;
}
async function guardarModelo(nome, tipo, ref){
  const ms = modelosCfg(); if (!nome || ms.some(m => m.nome.toLowerCase() === nome.toLowerCase() && (m.ref || "") === (ref || ""))) return;
  await put("config", "geral", Object.assign({}, S.config, {modelos: ms.concat({id:uid(), ref:ref || "", nome, tipo})}));
}
const resumoDivisao = (total, ps, pp) => { if (!total || !ps) return ""; const sac = []; for (let r = total; r > 0; r -= ps) sac.push(Math.min(ps, r));
  return `Serão criadas ${sac.length} ${plural(sac.length,"sacola","sacolas")} (${sac.map(x => x + " peças").join(", ")}), cada uma dividida em pacotes de ${pp} peças: ${sac.map(x => dividirPacotes(x, pp).length).join(" + ")} pacotes.`; };
function modalNovoPedido(opts){
  opts = opts || {};
  const cl = list("clientes").sort((a,b) => a.nome.localeCompare(b.nome)), ms = modelosCfg();
  const etTxt = t => etapasDoTipo(t).map(e => e.nome).join("\n");
  const blocoItem = () => `<div class="ped-it">
      <div class="ped-it-h"><b class="it-n">Peça 1</b><button type="button" class="btn sm it-rm" aria-label="Remover esta peça">${svg("trash")} Remover</button></div>
      <div class="row"><label class="fld"><span>Modelo <small class="muted">(da Biblioteca de modelos)</small></span><select class="it-tipo">${[...TIPOS].sort((a, b) => cmpNum(TIPO_NOME[a], TIPO_NOME[b])).map(t => `<option value="${t}">${esc(TIPO_NOME[t])}</option>`).join("")}</select></label>
        <label class="fld" style="flex:0 1 190px"><span>Cor</span><input class="it-cor" placeholder="Ex.: Amarelo" autocomplete="off"></label></div>
      <div class="sx-box">
        <div class="sx-h"><b>Sacolas e pacotes</b><span class="muted">Quantas sacolas, quantos pacotes em cada uma e quantas peças em cada pacote. Dá para mudar depois.</span></div>
        <div class="sx-q"><label class="fld"><span>Sacolas</span><input class="sx-ns" type="number" min="1" value="1"></label><span class="sx-x">×</span>
          <label class="fld"><span>Pacotes em cada sacola</span><input class="sx-np" type="number" min="1" placeholder="Ex.: 6"></label><span class="sx-x">×</span>
          <label class="fld"><span>Peças em cada pacote</span><input class="sx-pp" type="number" min="1" placeholder="Ex.: 9"></label>
          <button type="button" class="btn sx-gerar">Montar</button></div>
        <div class="it-plano"></div>
        <div class="row" style="align-items:flex-end"><label class="fld" style="flex:0 1 170px"><span>Total de peças</span><input class="it-pc" type="number" readonly tabindex="-1" placeholder="0"></label><label class="fld" style="flex:0 1 200px"><span>Preço por peça (R$)</span><input class="it-pr" type="number" min="0" step="0.01" placeholder="Ex.: 17,50"></label></div></div>
      <p class="muted it-info" style="margin:0;font-size:12.5px"></p>
      <details class="it-etd"><summary><span class="it-ets"></span> <span class="lnk-s">ajustar só neste pedido</span></summary>
        <label class="fld" style="margin-top:8px"><span>Etapas desta peça <small class="muted">(uma por linha, na ordem · a última é o acabamento)</small></span><textarea class="it-et" rows="5">${esc(etTxt(TIPOS[0] || "VESTIDO"))}</textarea></label>
        <div style="margin-top:6px"><button type="button" class="btn sm it-pad">Voltar às etapas do modelo</button></div></details></div>`;
  $("#modal").innerHTML = `<div class="scrim" data-close="1"><div class="modal wide" role="dialog" aria-modal="true" aria-labelledby="np-t"><h3 id="np-t">Novo pedido</h3>
    <form id="f-np" style="display:grid;gap:12px">
      <div class="row"><label class="fld" style="flex:0 1 120px"><span>Número</span><input id="np-num" type="number" value="${nextNum("pedidos","numero",1000)}" required></label>
        <label class="fld"><span>Cliente</span><input id="np-cli" list="dl-cli" required placeholder="Nome do cliente" autocomplete="off"></label><datalist id="dl-cli">${cl.map(c => `<option value="${esc(c.nome)}">`).join("")}</datalist>
        <label class="fld" style="flex:0 1 170px"><span>Entrega</span><input id="np-ent" type="date" required value="${dayKey(now()+10*DAY)}"></label>
        <label class="fld" style="flex:0 1 230px"><span>Grupo semanal</span><select id="np-sem"></select></label></div>
      <datalist id="dl-mod">${ms.map(m => `<option value="${esc(modeloLabel(m))}">`).join("")}</datalist>
      <div id="np-itens" style="display:grid;gap:12px"></div>
      <div><button type="button" class="btn" id="np-add">${svg("plus")} Adicionar outra peça neste pedido</button></div>
      <p class="muted" id="np-tot" style="margin:0;font-size:12.5px"></p>
      <label style="display:flex;gap:8px;align-items:center;font-size:13.5px"><input type="checkbox" id="np-lib"> Liberar já para produção (aparece no app das costureiras)</label>
      <div class="acts"><button type="button" class="btn" data-close="1">Cancelar</button><button class="btn pri">Criar pedido, sacolas e pacotes</button></div></form></div></div>`;
  const acharMod = v => { v = v.trim().toLowerCase(); return ms.find(m => modeloLabel(m).toLowerCase() === v || m.nome.toLowerCase() === v || (m.ref && m.ref.toLowerCase() === v)); };
  const blocos = () => $$("#np-itens .ped-it");
  const total = () => { const bs = blocos(), pc = bs.reduce((a, b) => a + (+b.querySelector(".it-pc").value || 0), 0);
    bs.forEach((b, i) => { b.querySelector(".it-n").textContent = "Peça " + (i + 1); b.querySelector(".it-rm").style.display = bs.length > 1 ? "" : "none"; });
    const minNovo = bs.reduce((a, b) => a + previsaoPeca(b.querySelector(".it-tipo").value, etapasTexto(b.querySelector(".it-et").value, b.querySelector(".it-tipo").value), +b.querySelector(".it-pc").value || 0).min, 0);
    const filaMin = Object.values(previsoes()).filter(x => x.prev <= ($("#np-ent").value || "9")).reduce((a, x) => a + x.min, 0), prevNovo = minNovo ? addUteis(hoje0(), (filaMin + minNovo) / capacidadeDia().min) : null;
    $("#np-tot").innerHTML = (bs.length > 1 ? `Pedido com ${bs.length} peças diferentes · ${pc} peças no total. Cada peça tem as próprias sacolas e atividades. ` : "")
      + (prevNovo ? `<b style="color:${prevNovo > $("#np-ent").value ? "var(--bad)" : "var(--ok)"}">Com a fila atual, fica pronto por volta de ${dBRy(prevNovo)}${prevNovo > $("#np-ent").value ? " — depois da entrega pedida" : ""}.</b>` : ""); };
  let nBloco = 0;
  const ligar = b => { const q = c => b.querySelector(c); ++nBloco;
    // sacolas → pacotes → peças, montadas aqui no pedido (o produto com grade só serve de ponto de partida)
    b._plano = [];
    const somaB = () => b._plano.reduce((a, sc) => a + sc.reduce((x, v) => x + (+v || 0), 0), 0);
    // a biblioteca não guarda grade: as sacolas e pacotes se montam só aqui no pedido
    const gerar = () => { b._g = null; q(".it-pc").value = somaB() || ""; };
    const desenhar = () => {
      q(".it-plano").innerHTML = b._plano.length ? `<div class="sx-l">${b._plano.map((sc, i) => `<div class="sx-s"><span class="sx-t">Sacola ${i + 1}<small>${sc.reduce((a, v) => a + (+v || 0), 0)} peças · ${sc.length} ${plural(sc.length, "pacote", "pacotes")}</small></span>
        <span class="sx-ps">${sc.map((v, k) => `<label class="pl-p"><small>P${k + 1}</small><input type="number" min="1" value="${v}" data-sxv="${i}|${k}" aria-label="Peças do pacote ${k + 1} da sacola ${i + 1}"><button type="button" data-sxx="${i}|${k}" aria-label="Tirar pacote ${k + 1} da sacola ${i + 1}">×</button></label>`).join("")}<button type="button" class="pl-add" data-sxa="${i}">+ pacote</button></span>
        <span class="sx-a"><button type="button" class="btn sm" data-sxd="${i}" title="Repetir esta sacola">Repetir</button><button type="button" class="btn sm" data-sxr="${i}" aria-label="Tirar sacola ${i + 1}">${svg("trash")}</button></span></div>`).join("")}</div>
        <button type="button" class="btn sm sx-mais">${svg("plus")} Sacola</button>` : `<p class="muted" style="margin:0;font-size:12.5px">Preencha acima e toque em <b>Montar</b>${b._g && b._g.grade ? ", ou use a grade do produto" : ""}.</p>${b._g && b._g.grade ? ` <button type="button" class="btn sm sx-usag">Usar a grade do produto (${b._g.grade.join(" · ")})</button>` : ""}`;
      const muda = () => { q(".it-pc").value = somaB() || ""; info(true); };
      q(".it-plano").querySelectorAll("[data-sxv]").forEach(i => i.addEventListener("input", () => { const [x, k] = i.dataset.sxv.split("|").map(Number); b._plano[x][k] = Math.max(0, +i.value | 0); i.closest(".sx-s").querySelector(".sx-t small").textContent = `${b._plano[x].reduce((a, v) => a + (+v || 0), 0)} peças · ${b._plano[x].length} ${plural(b._plano[x].length, "pacote", "pacotes")}`; q(".it-pc").value = somaB() || ""; total(); }));
      q(".it-plano").querySelectorAll("[data-sxv]").forEach(i => i.addEventListener("change", () => info(true)));
      q(".it-plano").querySelectorAll("[data-sxx]").forEach(x => x.addEventListener("click", () => { const [i, k] = x.dataset.sxx.split("|").map(Number); b._plano[i].splice(k, 1); if (!b._plano[i].length) b._plano.splice(i, 1); muda(); }));
      q(".it-plano").querySelectorAll("[data-sxa]").forEach(x => x.addEventListener("click", () => { const sc = b._plano[+x.dataset.sxa]; sc.push(sc[sc.length - 1] || +q(".sx-pp").value || 1); muda(); }));
      q(".it-plano").querySelectorAll("[data-sxd]").forEach(x => x.addEventListener("click", () => { const i = +x.dataset.sxd; b._plano.splice(i + 1, 0, b._plano[i].slice()); muda(); }));
      q(".it-plano").querySelectorAll("[data-sxr]").forEach(x => x.addEventListener("click", () => { b._plano.splice(+x.dataset.sxr, 1); muda(); }));
      const mais = q(".sx-mais"); if (mais) mais.addEventListener("click", () => { b._plano.push((b._plano[b._plano.length - 1] || [+q(".sx-pp").value || 1]).slice()); muda(); });
      const ug = q(".sx-usag"); if (ug) ug.addEventListener("click", () => { b._plano = [b._g.grade.slice()]; muda(); }); };
    q(".sx-gerar").addEventListener("click", () => { const ns = Math.max(1, +q(".sx-ns").value | 0), np = +q(".sx-np").value | 0, pp = +q(".sx-pp").value | 0;
      if (!np || !pp) return toast("Preencha os pacotes em cada sacola e as peças em cada pacote.");
      b._plano = Array.from({length:ns}, () => Array(np).fill(pp)); q(".it-pc").value = somaB(); info(true); });
    const info = soPlano => { gerar(); desenhar(); const qt = +q(".it-pc").value;
      const ets = etapasTexto(q(".it-et").value, q(".it-tipo").value); q(".it-ets").innerHTML = `<b>Etapas</b> ${q(".it-et").dataset.mexeu ? "(ajustadas neste pedido)" : `(do modelo ${esc(TIPO_NOME[q(".it-tipo").value] || "")})`}: ${ets.map(e => esc(e.nome) + (e.externa ? " <small>(fora)</small>" : "")).join(" → ")}`;
      const pl = b._plano || [], np = pl.reduce((a, sc) => a + sc.length, 0);
      q(".it-info").textContent = (qt ? `${pl.length} ${plural(pl.length, "sacola", "sacolas")} e ${np} ${plural(np, "pacote", "pacotes")}.` : "Monte as sacolas acima.") + " " + txtPrev(previsaoPeca(q(".it-tipo").value, etapasTexto(q(".it-et").value, q(".it-tipo").value), qt), qt); total(); };
    const trocarTipo = () => { if (!q(".it-et").dataset.mexeu) q(".it-et").value = etTxt(q(".it-tipo").value); info(); };
    q(".it-tipo").addEventListener("change", trocarTipo);
    q(".it-et").addEventListener("input", () => { q(".it-et").dataset.mexeu = "1"; info(); });
    q(".it-pad").addEventListener("click", () => { delete q(".it-et").dataset.mexeu; q(".it-et").value = etTxt(q(".it-tipo").value); info(); });
    q(".it-rm").addEventListener("click", () => { b.remove(); total(); });
    info(); };
  const optsSem = sel => { const base = segDe(dayKey(now())), ks = new Set(); for (let w = -3; w <= 12; w++) ks.add(segDe(dayKey(new Date(base + "T12:00:00").getTime() + w*7*DAY))); if (sel) ks.add(sel);
    $("#np-sem").innerHTML = [...ks].sort().map(k => `<option value="${k}" ${k===sel?"selected":""}>${semLabel(k)}</option>`).join(""); };
  optsSem(opts.semana || segDe($("#np-ent").value));
  $("#np-sem").addEventListener("change", () => $("#np-sem").dataset.mexeu = "1");
  $("#np-ent").addEventListener("change", () => { if (!$("#np-sem").dataset.mexeu) optsSem(segDe($("#np-ent").value)); total(); });
  const addItem = () => { $("#np-itens").insertAdjacentHTML("beforeend", blocoItem()); const b = blocos().slice(-1)[0]; ligar(b); total(); return b; };
  addItem();
  $("#np-add").addEventListener("click", () => { const b = addItem(); b.querySelector(".it-tipo").focus(); });
  $("#f-np").addEventListener("submit", async e => { e.preventDefault();
    const libHoje = $("#np-lib").checked, nome = $("#np-cli").value.trim(), num = +$("#np-num").value, ent = $("#np-ent").value, sem = $("#np-sem").value;
    const itens = []; for (const b of blocos()){ const q = c => b.querySelector(c), m = null, tipo = q(".it-tipo").value, mt = tipoPorId(tipo) || {nome:TIPO_NOME[tipo] || tipo}, et = etapasTexto(q(".it-et").value, q(".it-tipo").value);
      if (!et.length){ toast("Escreva pelo menos uma atividade para cada peça."); q(".it-et").focus(); return; }
      itens.push({m, tipo, nomeMod: mt.nome, modelo:(mt.ref ? mt.ref + " · " : "") + mt.nome, cor:q(".it-cor").value.trim(), pecas:+q(".it-pc").value, preco:+q(".it-pr").value || 0, porSacola:b._g && b._g.grade ? somaGrade(b._g.grade) : (S.config.pecasSacola || 49), divisao:null, grade:b._g ? b._g.grade : null, plano:(b._plano || []).map(sc => sc.filter(v => v > 0)).filter(sc => sc.length), etapas:et, etapasProprias:!!q(".it-et").dataset.mexeu});
      const it = itens[itens.length - 1], sm = somaPlano(it.plano); if (sm !== it.pecas){ toast(`Peça ${itens.length}: a soma dos pacotes (${sm}) não bate com a quantidade (${it.pecas}). Ajuste os pacotes.`); return; } }
    if (itens.some(i => !i.pecas || !i.plano.length)){ toast("Monte as sacolas e pacotes de cada peça (Sacolas × Pacotes × Peças e toque em Montar)."); return; }
    if (!nome || !itens.length || itens.some(i => !i.pecas || !i.porSacola || !i.nomeMod)) return;
    closeModal();
    const cid = await clientePorNome(nome);
    const npid = await criarPedido({numero:num, clienteId:cid, itens, entrega:ent, semana:sem});
    if (libHoje) await liberarPedido(npid);
    const nS = itens.reduce((a, i) => a + i.plano.length, 0);
    toast(libHoje ? `Pedido criado com ${nS} ${plural(nS,"sacola","sacolas")} e liberado: já aparece no app das costureiras.` : `Pedido criado com ${nS} ${plural(nS,"sacola","sacolas")}. Libere em “Liberado para produzir hoje” quando for a hora.`);
  });
  bindClose();
}
function modalNovaSacola(pidSel){
  const peds = list("pedidos").filter(p => !pedConcluido(p.id)).sort((a,b) => cmpNum(b.numero, a.numero));
  if (!peds.length){ toast("Crie um pedido primeiro no Cronograma."); return; }
  $("#modal").innerHTML = `<div class="scrim" data-close="1"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="ns-t"><h3 id="ns-t">Nova sacola</h3>
    <form id="f-ns" style="display:grid;gap:12px"><label class="fld"><span>Pedido</span><select id="ns-ped">${peds.map(p => `<option value="${p.id}" ${p.id===pidSel?"selected":""}>#${p.numero} · ${esc(prodCurto(p))} · ${esc(cliName(p.clienteId))}</option>`).join("")}</select></label>
      <label class="fld" id="ns-itw"><span>Peça do pedido</span><select id="ns-it"></select></label>
      <div class="row"><label class="fld"><span>Peças na sacola</span><input id="ns-pc" type="number" min="1" value="${S.config.pecasSacola||49}" required></label></div>
      <p class="muted" id="ns-info" style="margin:0;font-size:12.5px"></p>
      <div class="acts"><button type="button" class="btn" data-close="1">Cancelar</button><button class="btn pri" id="ns-ok">Criar sacola SC${proxSacola(pidSel || (peds[0] || {}).id)}</button></div></form></div></div>`;
  const gNs = () => { const p = S.pedidos[$("#ns-ped").value] || {}, it = itensDe(p)[+$("#ns-it").value || 0] || {}; return gradeEfetiva(it.tipo || p.tipo, modeloPorLabel(it.modelo)); };
  const pacNs = pc => { const g = gNs(); return g.grade ? pacotesDe(pc, {modo:"lista", lista:g.grade}) : pacotesDe(pc, DIV_PADRAO()); };
  const info = () => { const pc = +$("#ns-pc").value; $("#ns-info").textContent = pc ? `Pacotes: ${pacNs(pc).join(", ")} peças (segue ${gNs().origem}). Depois de criada, dá para ajustar cada pacote ao abrir ele.` : ""; };
  const itens = () => { const is = itensDe(S.pedidos[$("#ns-ped").value] || {}); $("#ns-it").innerHTML = is.map((i, x) => `<option value="${x}">${esc(itemLabel(i))} · ${TIPO_NOME[i.tipo] || ""}</option>`).join(""); $("#ns-itw").style.display = is.length > 1 ? "" : "none"; };
  $("#ns-ped").addEventListener("change", () => { itens(); $("#ns-ok").textContent = "Criar sacola SC" + proxSacola($("#ns-ped").value); }); itens();
  $("#ns-pc").addEventListener("input", info); $("#ns-it").addEventListener("change", info); $("#ns-ped").addEventListener("change", info); info();
  $("#f-ns").addEventListener("submit", async e => { e.preventDefault(); const pid = $("#ns-ped").value, pc = +$("#ns-pc").value, pacs = pacNs(pc), p = S.pedidos[pid], g = "SC" + proxSacola(pid), it = itensDe(p)[+$("#ns-it").value || 0]; closeModal();
    await criarSacolas(pid, pc, pc, null, it.tipo || tipoDe(p.produto), Object.assign({plano:[pacs]}, it.id ? {item:it.id, modelo:it.modelo, cor:it.cor, etapas:it.etapas} : {}));
    const novos = Array.isArray(p.itens) ? p.itens.map(i => i.id === it.id ? Object.assign({}, i, {pecas:(i.pecas||0) + pc}) : i) : undefined;
    await patch("pedidos", pid, Object.assign({pecas:(p.pecas||0) + pc}, novos ? {itens:novos} : {})); toast(`Sacola ${g} criada com ${pacs.length} pacotes.`); });
  bindClose();
}

/* ---------- Grupos semanais: pedidos agrupados por semana, com faturamento, pagamento, NF e romaneio ---------- */
const segDe = key => { const d = new Date((key || dayKey(now())) + "T12:00:00"); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return dayKey(d.getTime()); };
const semanaDe = p => p.semana || segDe(p.entrega);
const semNum = k => pad(Math.ceil(+k.slice(8, 10) / 7));
const semLabel = k => `Semana ${semNum(k)} de ${MES_NOME[+k.slice(5, 7) - 1]} · ${dBR(k)} a ${dBR(dayKey(new Date(k + "T12:00:00").getTime() + 5*DAY))}`;
const MES_NOME = ["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
const semCfg = k => (S.config.semanas || {})[k] || {};
const setSem = (k, d) => put("config", "geral", Object.assign({}, S.config, {semanas:Object.assign({}, S.config.semanas || {}, {[k]:Object.assign({}, semCfg(k), d)})}));
const valorPed = p => { const v = itensDe(p).reduce((a, i) => a + (i.pecas || 0) * (+i.preco || 0), 0); return v || +p.valor || 0; };
function semLinhas(k){
  const out = []; list("pedidos").filter(p => semanaDe(p) === k).sort((a,b) => cmpNum(a.numero, b.numero)).forEach(p => itensDe(p).forEach((i, x) => out.push({p, i, x, total:(i.pecas || 0) * (+i.preco || 0)})));
  return out;
}
function semResumo(k){
  const ls = semLinhas(k), pecas = ls.reduce((a, l) => a + (l.i.pecas || 0), 0), peds = [...new Set(ls.map(l => l.p))];
  const fat = peds.reduce((a, p) => a + valorPed(p), 0), c = semCfg(k), desp = +c.despReal || +c.despPrev || 0;
  return {ls, pecas, fat, medio:pecas ? fat / pecas : 0, desp, saldo:fat - desp, c, peds};
}
function vSemanas(){
  const todas = [...new Set(list("pedidos").map(semanaDe))].sort(), meses = [...new Set(todas.map(k => k.slice(0, 7)))].sort().reverse();
  const mesAtual = dayKey(now()).slice(0, 7); if (!ui.semMes) ui.semMes = meses.includes(mesAtual) ? mesAtual : meses[0] || mesAtual;
  const ks = todas.filter(k => ui.semMes === "todas" || k.slice(0, 7) === ui.semMes);
  const tot = ks.map(semResumo).reduce((a, r) => ({p:a.p + r.pecas, f:a.f + r.fat, d:a.d + r.desp, ab:a.ab + (r.c.pago === "sim" ? 0 : r.fat)}), {p:0, f:0, d:0, ab:0});
  const seg = (k, campo, ops, atual) => `<div class="seg">${ops.map(([v, l, cor]) => `<button type="button" class="${atual === v ? "on " + cor : ""}" data-semset="${k}|${campo}|${v}" ${canWrite ? "" : "disabled"}>${l}</button>`).join("")}</div>`;
  const card = k => { const r = semResumo(k), c = r.c, mesNome = MES_NOME[+k.slice(5, 7) - 1];
    return `<section class="panel sem">
      <div class="sem-h"><span class="sem-n num">${semNum(k)}</span><div style="min-width:0"><b>Semana ${semNum(k)} de ${mesNome}</b><span class="muted">${dBR(k)} a ${dBR(dayKey(new Date(k + "T12:00:00").getTime() + 5*DAY))} · ${r.peds.length} ${plural(r.peds.length,"pedido","pedidos")} · ${r.ls.length} ${plural(r.ls.length,"modelo","modelos")}</span></div>
        <div class="hctl" style="margin-left:auto"><button class="btn sm out" data-romaneio="${k}|pdf">${svg("file")} Romaneio PDF</button><button class="btn sm out" data-romaneio="${k}|xls">${svg("down")} Excel</button>${canWrite ? `<button class="btn sm pri" data-semadd="${k}">${svg("plus")} Adicionar modelo</button>` : ""}</div></div>
      <div class="kpis k4" style="gap:10px;margin:12px 0">${[["Total de peças", fmtN(r.pecas), ""],["Faturamento", brl(r.fat), "ok"],["Preço médio", brl(r.medio) + "/pç", ""],[c.despReal ? "Saldo" : "Saldo previsto", brl(r.saldo), r.saldo >= 0 ? "ok" : "bad"]].map(([l, v, k2]) => `<div class="kpi" style="padding:10px 12px"><div class="l">${l}</div><div class="v num ${k2 ? "t-" + k2 : ""}" style="font-size:19px;margin-top:2px">${v}</div></div>`).join("")}</div>
      <div class="sem-ctl">
        <label><span>Pago</span>${seg(k, "pago", [["sim","Sim","ok"],["parcial","Parcial","warn"],["nao","Não","bad"]], c.pago || "nao")}</label>
        <label><span>Nota fiscal</span>${seg(k, "nf", [["pendente","Pendente","warn"],["emitida","Emitida","ok"]], c.nf || "pendente")}</label>
        <label><span>Data do pagamento</span><input type="date" data-semin="${k}|dataPagto" value="${esc(c.dataPagto || "")}" ${canWrite ? "" : "disabled"}></label>
        <label><span>Despesa prevista (R$)</span><input type="number" step="0.01" min="0" data-semin="${k}|despPrev" value="${c.despPrev || ""}" placeholder="0,00" ${canWrite ? "" : "disabled"}></label>
        <label><span>Despesa real (R$)</span><input type="number" step="0.01" min="0" data-semin="${k}|despReal" value="${c.despReal || ""}" placeholder="0,00" ${canWrite ? "" : "disabled"}></label>
      </div>
      <div class="tbl-wrap"><table><thead><tr><th>Pedido</th><th>Cliente</th><th>Modelo</th><th>Tipo</th><th class="r">Peças</th><th class="r">Preço/pç</th><th class="r">Total</th><th>Andamento</th><th>Entrega</th></tr></thead><tbody>
      ${r.ls.map(l => { const pr = Math.round(pedProg(l.p.id) * 100); return `<tr><td class="num"><a href="#" data-ped="${l.p.id}"><b>#${l.p.numero}</b></a></td><td class="nw">${esc(cliName(l.p.clienteId))}</td><td><b style="font-weight:600">${esc(itemLabel(l.i))}</b></td><td>${pill("acc", TIPO_NOME[l.i.tipo] || l.i.tipo || "—")}</td><td class="r num">${fmtN(l.i.pecas || 0)}</td>
        <td class="r">${canWrite ? `<input class="preco-in num" type="number" step="0.01" min="0" data-preco="${l.p.id}|${l.x}" value="${l.i.preco || ""}" placeholder="0,00" aria-label="Preço por peça">` : brl(l.i.preco)}</td><td class="r num">${l.total ? brl(l.total) : '<span class="muted">—</span>'}</td>
        <td><div class="prog"><div class="bar"><i style="width:${pr}%"></i></div><span class="num">${pr}%</span></div></td><td class="num">${dBR(l.p.entrega)}</td></tr>`; }).join("") || '<tr><td colspan="9" class="muted">Nenhum modelo nesta semana.</td></tr>'}</tbody></table></div></section>`; };
  return {title:"Grupos semanais", mtitle:"Semanas", sub:"Pedidos agrupados por semana, com faturamento, pagamento, nota fiscal e romaneio", right:canWrite ? `<button class="btn pri" data-act="novo-pedido">${svg("plus")} Novo pedido</button>` : "", body:`
    <section class="panel" style="margin-bottom:16px"><div class="row" style="align-items:center;gap:14px"><span class="pick">${svg("cal")}<select id="f-semmes" aria-label="Mês">${meses.map(m => `<option value="${m}" ${ui.semMes===m?"selected":""}>${MES_NOME[+m.slice(5)-1].replace(/^./, x => x.toUpperCase())} de ${m.slice(0,4)}</option>`).join("")}<option value="todas" ${ui.semMes==="todas"?"selected":""}>Todas as semanas</option></select></span>
      <div class="sem-tot">${[["Peças", fmtN(tot.p)],["Faturamento", brl(tot.f)],["Despesas", brl(tot.d)],["Saldo", brl(tot.f - tot.d)],["A receber", brl(tot.ab)]].map(([l, v]) => `<div><span class="muted">${l}</span><b class="num">${v}</b></div>`).join("")}</div></div></section>
    <div class="stack" style="gap:16px">${ks.map(card).join("") || '<section class="panel"><span class="muted">Nenhum pedido neste mês.</span></section>'}</div>`};
}
async function romaneio(k, tipo){
  const r = semResumo(k), emp = empNome(), nome = "romaneio-semana-" + semNum(k) + "-" + k;
  const rows = r.ls.map(l => [`#${l.p.numero} · ${cliName(l.p.clienteId)}`, l.i.modelo || "", l.i.cor || "", TIPO_NOME[l.i.tipo] || "", fmtN(l.i.pecas || 0), l.i.preco ? brl(+l.i.preco) : "—", l.total ? brl(l.total) : "—"]);
  if (tipo === "pdf") return pdf(nome, "Romaneio · " + semLabel(k), `${emp} · ${r.peds.length} ${plural(r.peds.length,"pedido","pedidos")} · NF ${r.c.nf === "emitida" ? "emitida" : "pendente"}`, ["Pedido · cliente","Modelo","Cor","Tipo","Peças","Preço/pç","Total"], rows,
    [["Peças", fmtN(r.pecas)],["Modelos", r.ls.length],["Preço médio", brl(r.medio)],["Total", brl(r.fat)]]);
  return xlsx(nome, [["Romaneio", [["Romaneio — " + semLabel(k)], [emp], [], ["Pedido","Cliente","Modelo","Cor","Tipo","Peças","Preço por peça","Total","Entrega"],
    ...r.ls.map(l => [l.p.numero, cliName(l.p.clienteId), l.i.modelo || "", l.i.cor || "", TIPO_NOME[l.i.tipo] || "", l.i.pecas || 0, +l.i.preco || 0, l.total, dBRy(l.p.entrega)]), [], ["Total", "", "", "", "", r.pecas, +r.medio.toFixed(2), r.fat]], [8,22,26,14,10,8,14,14,12]]]);
}
function bindSemanas(){
  const ms = $("#f-semmes"); if (ms) ms.addEventListener("change", () => { ui.semMes = ms.value; render(); });
  $$("[data-semset]").forEach(b => b.addEventListener("click", async () => { const [k, c, v] = b.dataset.semset.split("|"), cfg = semCfg(k);
    if (c !== "pago"){ setSem(k, {[c]:v}); return; }
    // semana paga: lança (ou tira) o recebimento em Contas a receber, sem digitar duas vezes
    const extra = {pago:v};
    if (v === "sim"){ const r = semResumo(k), dp = cfg.dataPagto || dayKey(now()); extra.dataPagto = dp;
      if (!cfg.lancId && r.fat > 0){ const id = uid(); await put("lancamentos", id, {tipo:"receber", parte:[...new Set(r.peds.map(p => cliName(p.clienteId)))].join(", "), categoria:"Venda de pedido", descricao:`${semLabel(k)} · pedidos ${r.peds.map(p => "#" + p.numero).join(", ")}`, valor:Math.round(r.fat*100)/100, vencimento:dp, pago:true, pagoEm:new Date(dp + "T12:00:00").getTime(), criado:now(), semana:k});
        extra.lancId = id; toast(`Recebimento de ${brl(r.fat)} lançado em Contas a receber.`); } }
    else if (cfg.lancId){ if (S.lancamentos[cfg.lancId]) await del("lancamentos", cfg.lancId); extra.lancId = null; toast("Recebimento da semana retirado de Contas a receber."); }
    setSem(k, extra); }));
  // salvar fora do evento: o change também dispara no blur, e re-renderizar dentro dele quebra o DOM
  $$("[data-semin]").forEach(i => i.addEventListener("change", () => setTimeout(() => { const [k, c] = i.dataset.semin.split("|"); setSem(k, {[c]: i.type === "number" ? (+i.value || 0) : i.value}); toast("Semana atualizada."); })));
  $$("[data-preco]").forEach(i => i.addEventListener("change", () => setTimeout(() => { const [pid, x] = i.dataset.preco.split("|"), p = S.pedidos[pid]; if (!p) return;
    const itens = itensDe(p).map((it, j) => Object.assign({}, it, {id:it.id || "i" + (j + 1)}, j === +x ? {preco:+i.value || 0} : {}));
    const v = itens.reduce((a, it) => a + (it.pecas || 0) * (+it.preco || 0), 0); patch("pedidos", pid, {itens, valor:v || null}); toast("Preço atualizado."); })));
  $$("[data-romaneio]").forEach(b => b.addEventListener("click", () => { const [k, t] = b.dataset.romaneio.split("|"); romaneio(k, t); }));
  $$("[data-semadd]").forEach(b => b.addEventListener("click", () => modalNovoPedido({semana:b.dataset.semadd})));
}

/* ---------- Etiquetas com QR code: a costureira aponta a câmera e cai direto no pacote ---------- */
function etiquetas(pacotes, titulo){
  if (!pacotes.length){ toast("Nenhum pacote para imprimir."); return; }
  if (typeof QR === "undefined"){ toast("Gerador de QR code não carregou. Recarregue a página."); return; }
  const k = PROD_TOKEN || (MODE === "local" ? "DEMONSTRACAO" : null);
  if (!k){ toast("Gere o link da produção primeiro em App da produção."); location.hash = "#costureira"; return; }
  const base = location.origin + "/producao?k=" + encodeURIComponent(k) + "#s/";
  const w = window.open("", "_blank"); if (!w){ toast("O navegador bloqueou a janela. Permita pop-ups para este site."); return; }
  const et = pacotes.map(s => { const p = pedOf(s), mod = s.modelo ? s.modelo + (s.cor ? " · " + s.cor : "") : prodCurto(p);
    return `<div class="et"><div class="tx"><div class="mk">Modelo <small>CONFECÇÃO</small></div><div class="sc">Sacola <b>${esc(s.grupo || s.codigo)}</b></div><div class="pc">Pacote ${s.pacote || "—"}</div>
      <div class="md">${esc(mod)}</div><div class="mt">${s.pecas} peças · Pedido #${p.numero || "—"}${(s.tipo || p.tipo) ? " · " + (TIPO_NOME[s.tipo || p.tipo] || "") : ""}</div><div class="dc">Aponte a câmera do celular para o código</div></div>
      <div class="qr">${QR.svg(base + s.id, {borda:2})}</div></div>`; }).join("");
  w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(titulo)}</title><style>
    @page{size:A4;margin:8mm}*{box-sizing:border-box}body{margin:0;font-family:Arial,Helvetica,sans-serif;color:#0d1b33}
    .bar{display:flex;gap:10px;align-items:center;padding:10px;background:#0a1a33;color:#fff;font-size:14px}.bar button{font-size:15px;padding:8px 16px;border-radius:8px;border:0;background:#1d5fe0;color:#fff;cursor:pointer}
    .g{display:grid;grid-template-columns:1fr 1fr;gap:4mm;padding:4mm}
    .et{border:1.5px dashed #9aa6b8;border-radius:3mm;padding:4mm;display:flex;gap:4mm;align-items:center;height:62mm;break-inside:avoid}
    .tx{flex:1;min-width:0}.mk{font-weight:700;letter-spacing:.12em;font-size:11pt}.mk small{font-size:7pt;letter-spacing:.3em}
    .sc{font-size:15pt;margin-top:2mm}.pc{font-size:26pt;font-weight:700;line-height:1.05}.md{font-size:11pt;font-weight:700;margin-top:2mm}
    .mt{font-size:10pt;color:#45556f;margin-top:1mm}.dc{font-size:8pt;color:#7d8aa0;margin-top:2mm}.qr{width:40mm;flex:none}.qr svg{width:40mm;height:40mm;display:block}
    @media print{.bar{display:none}}</style></head><body><div class="bar"><span>${esc(titulo)} · ${pacotes.length} ${pacotes.length === 1 ? "etiqueta" : "etiquetas"}</span><button onclick="print()">Imprimir</button></div><div class="g">${et}</div></body></html>`);
  w.document.close();
}

/* ---------- Quadro de costura ---------- */
function vQuadro(){
  const cs = ativas(), fila = list("sacolas").filter(s => s.status === "fila").sort((a,b) => (pedOf(a).entrega||"").localeCompare(pedOf(b).entrega||"") || a.codigo.localeCompare(b.codigo));
  const col = (titulo, cor, itens) => `<section class="panel" style="padding:14px"><div class="ph2" style="margin-bottom:10px"><i style="width:10px;height:10px;border-radius:3px;background:${cor};display:inline-block"></i>${titulo}<span class="r">${itens.length}</span></div><div class="stack" style="gap:8px">${itens.join("") || '<span class="muted" style="font-size:12px">Nada aqui.</span>'}</div></section>`;
  const sacCard = s => { const [k,t] = sacSit(s), p = pedOf(s), ag = s.atividades.filter(a => a.status === "andamento" || a.status === "pausada");
    return `<button class="sew ${s.status==="pausada"?"pausada":s.status==="andamento"?"andamento":"aguardando"}" data-sac="${s.id}" style="text-align:left;width:100%"><div class="meta"><b style="font-size:13.5px">${esc(s.codigo)}</b>${pill(k, s.status==="pausada" ? (s.pausaMotivo||"Pausada") : t)}</div><span class="muted" style="font-size:11.5px">#${p.numero} · ${esc(cliName(p.clienteId))} · entrega ${dBR(p.entrega)}</span>
      ${ag.map(a => `<div class="who">${avatar(a.costureira,22)}<span style="font-size:12px">${esc(first(a.costureira))} · ${esc(a.etapa)}</span><span class="num" style="margin-left:auto;font-size:12px;font-weight:600">${a.feitas||0}/${s.pecas}</span></div>`).join("")}
      <div style="display:flex;align-items:center;gap:8px">${etapasMini(s)}<span class="num" style="margin-left:auto;font-size:12px;font-weight:600">${Math.round(s.prog*100)}%</span></div></button>`; };
  const and = list("sacolas").filter(s => s.status === "andamento"), pau = list("sacolas").filter(s => s.status === "pausada"), conc = list("sacolas").filter(s => s.status === "concluida" && s.fim >= hoje0()).sort((a,b) => b.fim - a.fim);
  const sem = cs.filter(c => estadoCost(c.id)[0] === "aguardando"), livres = atvList().filter(a => a.status === "livre" && !a.externa).length;
  return {title:"Quadro de costura", sub:"Sacolas por situação · toque em uma sacola para ver as atividades", right:canWrite?`<button class="btn pri" data-act="nova-sacola">${svg("plus")} Nova sacola</button>`:"", body:`
  ${sem.length ? `<div class="banner" style="background:var(--accent-soft)">${svg("users")}<span><b style="color:var(--accent)">Sem atividade agora:</b> ${sem.map(c => esc(c.nome)).join(", ")}. Há ${livres} ${plural(livres,"atividade livre","atividades livres")} no app da produção.</span></div>` : ""}
  <div class="kpis k4" style="grid-template-columns:repeat(4,minmax(0,1fr));align-items:start">
    ${col("Na fila", "var(--idle)", fila.slice(0,30).map(sacCard))}${col("Em produção", "var(--ok)", and.map(sacCard))}${col("Pausadas", "var(--warn)", pau.map(sacCard))}${col("Concluídas hoje", "var(--accent)", conc.slice(0,8).map(sacCard))}
  </div>`};
}

/* ---------- Estoque ---------- */

/* ---------- Qualidade ---------- */
const ITENS_Q = ["Costura e acabamento","Medidas e especificações","Quantidade de peças","Identificação de defeitos","Retrabalho"];
function vQualidade(){
  const ins = list("inspecoes").sort((a,b) => b.data - a.data);
  if (!ui.qualSel || !S.inspecoes[ui.qualSel]) ui.qualSel = (ins[0]||{}).id || null;
  const sel = ui.qualSel ? Object.assign({id:ui.qualSel}, S.inspecoes[ui.qualSel]) : null;
  const ST = {aprovado:["ok","Aprovado"], reprovado:["bad","Reprovado"], andamento:["acc","Em andamento"]};
  const p = sel ? (S.pedidos[sel.pedidoId] || {}) : {}, s = sel ? S.sacolas[sel.sacolaId] : null;
  const picker = `<div class="hctl"><span class="pick" style="padding-left:6px"><select id="f-insp" aria-label="Inspeção">${ins.map(i => { const ss = S.sacolas[i.sacolaId], pp = S.pedidos[i.pedidoId]||{}; return `<option value="${i.id}" ${i.id===ui.qualSel?"selected":""}>${ss?esc(ss.codigo):"Pedido"} · #${pp.numero} · ${dBR(dayKey(i.data))} · ${i.resultado==="reprovada"?"Reprovada":i.resultado==="aprovada"?"Aprovada":"Em andamento"}</option>`; }).join("")}</select></span>${canWrite?`<button class="btn pri" data-act="nova-insp">${svg("plus")} Nova inspeção</button>`:""}</div>`;
  const body = sel ? `<section class="panel"><div class="g-main" style="grid-template-columns:minmax(0,1.7fr) minmax(0,1fr)"><div>
      <p class="muted" style="margin:0 0 12px;font-size:12.5px">${s ? esc(s.codigo) + " · " : ""}${esc(cliName(p.clienteId))} · ${dBRy(dayKey(sel.data))} ${hm(sel.data)}${s && s.finalCost ? " · acabamento " + esc(cName(s.finalCost)) : ""} · ${sel.resultado==="reprovada" ? pill("bad","Reprovada") : sel.resultado==="aprovada" ? pill("ok","Aprovada") : pill("acc","Em andamento")}</p>
      <div class="tbl-wrap"><table><thead><tr><th>Item</th><th>Status</th><th>Observações</th></tr></thead><tbody>${(sel.itens||[]).map((it,i) => `<tr><td>${esc(it.item)}</td><td>${canWrite ? `<select data-qi="${i}" aria-label="Status de ${esc(it.item)}" class="pill p-${ST[it.status][0]}" style="border:0">${Object.entries(ST).map(([k,v]) => `<option value="${k}" ${it.status===k?"selected":""}>${v[1]}</option>`).join("")}</select>` : pill(...ST[it.status])}</td><td class="muted">${esc(it.obs||"–")}</td></tr>`).join("")}</tbody></table></div>
      ${canWrite?`<div class="row" style="margin-top:12px"><button class="btn bad sm" data-delinsp="${sel.id}">${svg("trash")} Excluir inspeção</button></div>`:""}</div>
    <div><div style="font-size:13px;font-weight:600;margin-bottom:10px">Fotos da inspeção</div><div class="photos">${(sel.fotos||[]).map(f => `<img src="${f}" alt="Foto da inspeção">`).join("")}${canWrite && (sel.fotos||[]).length < 6 ? `<label class="addph">${svg("camera")}<span>Adicionar foto</span><input type="file" accept="image/*" id="q-foto" hidden></label>` : ""}</div></div></div></section>`
    : `<section class="panel"><div class="empty"><h3>Nenhuma inspeção</h3><p>Registre a primeira inspeção de qualidade de uma sacola concluída.</p></div></section>`;
  return {title: sel ? `Checklist de Qualidade – Pedido #${p.numero}` : "Checklist de Qualidade", mtitle:"Qualidade", sub:"Checklist e inspeções da produção", right:picker, body};
}
function vRetrabalho(){
  const ins = list("inspecoes").filter(i => i.resultado === "reprovada" || i.retrabalhoEm).sort((a,b) => b.data - a.data);
  return {title:"Retrabalho", sub:"Sacolas reprovadas na inspeção e a correção de cada uma", body:`<section class="panel"><div class="tbl-wrap"><table><thead><tr><th>Sacola</th><th>Pedido</th><th>Cliente</th><th>Costureira</th><th>Defeito</th><th>Inspeção</th><th>Status</th><th class="r">Ações</th></tr></thead><tbody>
    ${ins.map(i => { const s = list("sacolas").find(x => x.id === i.sacolaId) || {costureiras:[]}, p = S.pedidos[i.pedidoId] || {}; return `<tr><td><b>${esc(s.codigo||"—")}</b></td><td class="num">#${p.numero}</td><td>${esc(cliName(p.clienteId))}</td><td>${i.origem === "costureira" ? `${esc(cName(i.costureira))} <span class="pill acc" style="font-size:10.5px">pelo app</span>` : s.costureiras.length?esc(s.costureiras.map(first).join(", ")):"—"}</td><td>${esc(i.motivo||"—")}</td><td class="num">${dBR(dayKey(i.data))}</td><td>${i.retrabalhoEm ? pill("ok","Concluído") : pill("acc","Em andamento")}</td><td class="r nw">${!i.retrabalhoEm && canWrite ? `<button class="btn sm pri" data-retok="${i.id}">${svg("check")} Concluir retrabalho</button>` : i.retrabalhoEm ? `<span class="muted num">${dBR(dayKey(i.retrabalhoEm))}</span>` : ""}</td></tr>`; }).join("") || '<tr><td colspan="8" class="muted">Nenhuma sacola reprovada. Ótimo sinal.</td></tr>'}
  </tbody></table></div></section>`};
}
function resultadoDe(itens){ return itens.some(i => i.status === "reprovado") ? "reprovada" : itens.every(i => i.status === "aprovado") ? "aprovada" : "andamento"; }
function modalInsp(){
  const ss = list("sacolas").filter(s => s.status === "concluida").sort((a,b) => b.fim - a.fim).slice(0,40);
  const quem = s => s.costureiras.length ? s.costureiras.map(first).join(", ") : "—";
  if (!ss.length){ toast("Ainda não há sacolas concluídas para inspecionar."); return; }
  $("#modal").innerHTML = `<div class="scrim" data-close="1"><div class="modal wide" role="dialog" aria-modal="true" aria-labelledby="qi-t"><h3 id="qi-t">Nova inspeção de qualidade</h3>
    <form id="f-insp" style="display:grid;gap:12px"><label class="fld"><span>Sacola</span><select id="qi-sac">${ss.map(s => `<option value="${s.id}">${esc(s.codigo)} · #${pedOf(s).numero} ${esc(cliOfSac(s))} · ${esc(quem(s))}</option>`).join("")}</select></label>
      <div class="tbl-wrap"><table><thead><tr><th>Item</th><th>Status</th><th>Observação</th></tr></thead><tbody>${ITENS_Q.map((it,i) => `<tr><td>${it}</td><td><select id="qi-s${i}" aria-label="Status"><option value="aprovado">Aprovado</option><option value="reprovado">Reprovado</option><option value="andamento">Em andamento</option></select></td><td><input id="qi-o${i}" placeholder="–" style="border:1px solid var(--line-2);border-radius:8px;padding:6px 8px;width:100%;background:var(--surface)"></td></tr>`).join("")}</tbody></table></div>
      <div class="acts"><button type="button" class="btn" data-close="1">Cancelar</button><button class="btn pri">Salvar inspeção</button></div></form></div></div>`;
  $("#f-insp").addEventListener("submit", e => { e.preventDefault(); const sid = $("#qi-sac").value, itens = ITENS_Q.map((it,i) => ({item:it, status:$("#qi-s"+i).value, obs:$("#qi-o"+i).value.trim()}));
    const id = uid(), rep = itens.find(i => i.status === "reprovado"); put("inspecoes", id, {pedidoId:S.sacolas[sid].pedidoId, sacolaId:sid, data:now(), itens, resultado:resultadoDe(itens), motivo: rep ? (rep.obs || rep.item) : "", fotos:[]});
    ui.qualSel = id; closeModal(); if (route() !== "qualidade") location.hash = "qualidade"; toast("Inspeção registrada."); });
  bindClose();
}
function fotoParaDataURL(file){ return new Promise((ok, no) => { const r = new FileReader(); r.onload = () => { const img = new Image(); img.onload = () => { const k = Math.min(1, 520/Math.max(img.width, img.height)), c = document.createElement("canvas"); c.width = Math.round(img.width*k); c.height = Math.round(img.height*k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); ok(c.toDataURL("image/jpeg", .62)); }; img.onerror = no; img.src = r.result; }; r.onerror = no; r.readAsDataURL(file); }); }

// meta do dia de cada costureira (peças costuradas somando as etapas): a dela, ou a padrão, ou a automática
const metaAuto = () => { const nEt = TIPOS.reduce((a, t) => a + etapasDoTipo(t).length, 0) / TIPOS.length || 5; return Math.round((S.config.meta || 450) * nEt / Math.max(1, ativas().length)); };
const metaCost = cid => +((S.costureiras[cid] || {}).meta) || +S.config.metaCostureira || metaAuto();

/* ---------- Previsão de entrega e capacidade (base: tempo real medido de cada etapa) ---------- */
const diasSemanaCfg = () => [6, 7].includes(+S.config.diasSemana) ? +S.config.diasSemana : 5;
// 5 = seg a sex · 6 = seg a sáb · 7 = seg a dom
const diaUtil = t => { const d = new Date(t).getDay(), n = diasSemanaCfg(); return n === 7 || (d !== 0 && (n === 6 || d !== 6)); };
function addUteis(t0, dias){ let t = t0, n = Math.max(0, dias); while (!diaUtil(t)) t += DAY; while (n > 1){ t += DAY; if (diaUtil(t)) n -= 1; } return dayKey(t); }
function uteisEntre(a, b){ let n = 0; for (let t = a; t < b; t += DAY) if (diaUtil(t)) n++; return n; }
// minutos de costura que a fábrica faz por dia útil: média dos últimos 14 dias com produção (ou estimativa pelas costureiras ativas)
function capacidadeDia(){
  return memo("capDia", () => { const t0 = hoje0() - 14*DAY, dia = {};
    atvList().forEach(a => { if (a.inicio && a.inicio >= t0 && a.inicio < hoje0()){ const k = dayKey(a.inicio); dia[k] = (dia[k] || 0) + prodMs(a); } });
    const ds = Object.values(dia).filter(v => v > 30*60000), est = Math.max(1, ativas().length) * (S.config.horasDia || 8) * 60 * 0.8;
    return ds.length >= 3 ? {min: ds.reduce((a,b) => a + b, 0) / ds.length / 60000, medida:true} : {min: est, medida:false}; });
}
// minutos por peça de cada etapa (histórico real); se a etapa é nova, usa a média do tipo
function minPecaMapa(){
  return memo("minPeca", () => { const m = {}, tipo = {}, all = []; relEtapas().forEach(o => { m[o.tipo + "|" + o.etapa.toLowerCase()] = o.minPeca; (tipo[o.tipo] = tipo[o.tipo] || []).push(o.minPeca); all.push(o.minPeca); });
    const avg = l => l && l.length ? l.reduce((a,b) => a + b, 0) / l.length : null; const g = avg(all) || 2;
    return (tp, et) => m[tp + "|" + String(et).trim().toLowerCase()] ?? avg(tipo[tp]) ?? g; });
}
function restanteMin(pid){ const mp = minPecaMapa(); return sacsDoPedido(pid).reduce((x, s) => x + s.atividades.reduce((y, a) => a.status === "concluida" ? y : y + Math.max(0, s.pecas - (a.feitas || 0)) * mp(tipoSac(s), a.etapa), 0), 0); }
// fila: pedidos em aberto na ordem de entrega; a previsão de cada um soma o trabalho que vem antes dele
function previsoes(){
  return memo("prev", () => { const cap = capacidadeDia().min, out = {}; let cum = 0;
    list("pedidos").filter(p => sacsDoPedido(p.id).length && !pedConcluido(p.id)).sort((a,b) => a.entrega.localeCompare(b.entrega) || cmpNum(a.numero, b.numero)).forEach(p => {
      const r = restanteMin(p.id); cum += r; const prev = addUteis(hoje0(), cum / cap), folga = Math.round((new Date(p.entrega + "T12:00:00") - new Date(prev + "T12:00:00")) / DAY);
      out[p.id] = {min:r, prev, folga, risco: prev > p.entrega}; });
    return out; });
}
const prevTxt = pv => !pv ? "" : pv.risco ? `pode atrasar ${-pv.folga} ${-pv.folga === 1 ? "dia" : "dias"}` : pv.folga === 0 ? "termina no dia da entrega" : `${pv.folga} ${pv.folga === 1 ? "dia" : "dias"} de folga`;
const prevPill = pid => { const pv = previsoes()[pid]; if (!pv) return ""; return pill(pv.risco ? "bad" : pv.folga <= 1 ? "warn" : "ok", `Previsão ${dBR(pv.prev)}`); };
// capacidade das próximas semanas: carga das entregas da semana × o que a equipe consegue costurar
function semanasCarga(n){
  const cap = capacidadeDia().min, seg0 = new Date(segDe(dayKey(now())) + "T00:00:00").getTime(), pv = previsoes(), out = [];
  for (let w = 0; w < n; w++){ const a = seg0 + w*7*DAY, b = a + 7*DAY, ini = Math.max(a, hoje0());
    const peds = list("pedidos").filter(p => pv[p.id] && (w === 0 ? p.entrega < dayKey(b) : p.entrega >= dayKey(a) && p.entrega < dayKey(b)));
    const carga = peds.reduce((x, p) => x + pv[p.id].min, 0), capW = cap * uteisEntre(ini, b);
    out.push({seg:dayKey(a), carga, cap:capW, pct: capW ? carga / capW * 100 : (carga ? 999 : 0), peds}); }
  return out;
}
function painelCapacidade(){
  const ws = semanasCarga(4), c = capacidadeDia(), mp = minPecaMapa(), mpp = TIPOS.reduce((x, t) => x + etapasDoTipo(t).reduce((y, e) => y + mp(t, e.nome), 0), 0) / TIPOS.length;
  return `<section class="panel" style="margin-bottom:16px"><div class="ph2" style="margin-bottom:4px">${svg("cal")} Planejamento das próximas semanas</div>
    <p class="muted" style="margin:0 0 12px;font-size:12.5px">Trabalho que falta dos pedidos com entrega em cada semana, comparado com o que a equipe costura (${c.medida ? "média medida dos últimos dias" : "estimativa pelas costureiras ativas"}: ${hmin(c.min*60000)} de costura por dia útil). A semana atual inclui os atrasados.</p>
    <div class="cap-g">${ws.map(w => { const k = w.pct > 100 ? "bad" : w.pct > 85 ? "warn" : "ok", livre = Math.max(0, w.cap - w.carga), cabem = Math.floor(livre / Math.max(.5, mpp));
      return `<div class="cap-w"><div class="cap-t"><b>${semLabel(w.seg).replace(/ ·.*/, "")}</b><span class="muted">${dBR(w.seg)} a ${dBR(dayKey(new Date(w.seg + "T12:00:00").getTime() + 5*DAY))}</span></div>
        <div class="bar ${k === "bad" ? "bad" : k === "warn" ? "warn" : ""}" style="height:10px"><i style="width:${Math.min(100, w.pct)}%"></i></div>
        <div class="cap-n"><span class="num"><b>${w.pct >= 999 ? "—" : Math.round(w.pct) + "%"}</b> ocupada</span><span class="muted">${w.peds.length} ${plural(w.peds.length,"pedido","pedidos")}</span></div>
        <div class="cap-s ${k}">${w.pct > 100 ? `Falta tempo: ~${hmin((w.carga - w.cap)*60000)} além da capacidade` : `Cabem mais ~${fmtN(cabem)} peças`}</div></div>`; }).join("")}</div></section>`;
}

/* ---------- Liberação do dia (o que as costureiras veem no app) ---------- */
const hojeKey = () => dayKey(now());
// liberado vale até o pedido terminar (ou até a gestão tirar); pedidos antigos liberados só no dia continuam funcionando
const estaLiberado = p => !!p && (!!p.liberado || p.liberadoDia === hojeKey() || (!!p.liberarEm && p.liberarEm <= hojeKey()));
const agendado = p => !!p && !estaLiberado(p) && !!p.liberarEm && p.liberarEm > hojeKey();
async function agendarPedido(pid, dia){ if (!dia || dia <= hojeKey()) return liberarPedido(pid); await patch("pedidos", pid, {liberarEm:dia}); auditarTxt(`Agendou a liberação do pedido #${S.pedidos[pid].numero} para ${dBR(dia)}`); }
const liberadosHoje = () => list("pedidos").filter(p => estaLiberado(p) && !pedConcluido(p.id)).sort((a,b) => (a.ordemDia||99) - (b.ordemDia||99) || cmpNum(a.numero, b.numero));
const pedAberto = p => !pedConcluido(p.id);
// pedido liberado entra sempre no FIM da fila: o que as costureiras já estão fazendo continua em cima
async function liberarPedido(pid){ const ls = liberadosHoje().filter(p => p.id !== pid), n = Math.max(ls.length, 0, ...ls.map(p => +p.ordemDia || 0)); await patch("pedidos", pid, {liberado:true, liberadoDia:hojeKey(), ordemDia:n + 1, liberarEm:null}); await compactarOrdem(); }
// quando um pedido termina, a ordem fica com buracos (1, 3, 4…): renumera 1, 2, 3… mantendo a sequência
async function compactarOrdem(){ if (!canWrite) return; const ls = liberadosHoje(); for (let i = 0; i < ls.length; i++) if (ls[i].ordemDia !== i + 1) await patch("pedidos", ls[i].id, {ordemDia:i + 1}); }
async function tirarPedido(pid){ await patch("pedidos", pid, {liberado:false, liberadoDia:null, ordemDia:null, liberarEm:null}); const ls = liberadosHoje(); for (let i = 0; i < ls.length; i++) if (ls[i].ordemDia !== i + 1) await patch("pedidos", ls[i].id, {ordemDia:i + 1}); }
async function moverPedido(pid, dir){ const ls = liberadosHoje(), i = ls.findIndex(p => p.id === pid), j = i + dir; if (i < 0 || j < 0 || j >= ls.length) return;
  await patch("pedidos", ls[i].id, {ordemDia:j + 1}); await patch("pedidos", ls[j].id, {ordemDia:i + 1}); }
function painelLiberados(compacto){
  const ls = liberadosHoje(), cand = list("pedidos").filter(p => pedAberto(p) && !estaLiberado(p) && !agendado(p)).sort((a,b) => (a.entrega||"").localeCompare(b.entrega||"") || cmpNum(a.numero, b.numero));
  const ontem = list("pedidos").filter(p => !p.liberado && p.liberadoDia && p.liberadoDia < hojeKey() && pedAberto(p)), ultDia = ontem.reduce((m,p) => p.liberadoDia > m ? p.liberadoDia : m, ""), repetir = ontem.filter(p => p.liberadoDia === ultDia);
  const ags = list("pedidos").filter(p => pedAberto(p) && agendado(p)).sort((a, b) => a.liberarEm.localeCompare(b.liberarEm) || cmpNum(a.numero, b.numero));
  const linha = (p, i) => { const pr = Math.round(pedProg(p.id)*100), livres = atvList().filter(a => a.pedidoId === p.id && a.status === "livre" && !a.externa).length, [k,t] = pedSit(p);
    return `<div class="lib-it"><span class="lib-n">${i + 1}º</span><div class="lib-t" data-ped="${p.id}"><b>#${p.numero} · ${esc(prodCurto(p))}</b><span>${esc(cliName(p.clienteId))} · entrega ${dBR(p.entrega)} · ${pr}% feito · ${livres} ${plural(livres,"atividade livre","atividades livres")}</span></div>${pill(k,t)}
      ${canWrite ? `<span class="lib-a"><button class="btn sm" data-libmv="${p.id}:-1" ${i === 0 ? "disabled" : ""} aria-label="Subir">↑</button><button class="btn sm" data-libmv="${p.id}:1" ${i === ls.length - 1 ? "disabled" : ""} aria-label="Descer">↓</button><button class="btn sm" data-libtira="${p.id}">Tirar da produção</button></span>` : ""}</div>${pecasDoLib(p, i)}`; };
  // pedido com várias peças (sacolas de cores/modelos diferentes): cada peça aparece no app em separado, nesta ordem
  const pecasDoLib = (p, i) => { const its = Array.isArray(p.itens) ? p.itens : []; if (its.length < 2) return "";
    const sacI = it => list("sacolas").filter(x => x.pedidoId === p.id && x.item === it.id);
    const vis = its.map((it, k) => ({it, k, ss:sacI(it)})).filter(o => o.ss.length && !o.ss.every(x => x.status === "concluida"));
    if (vis.length < 2) return "";
    return `<div class="lib-pc">${vis.map((o, j) => { const ss = o.ss, ops = ss.reduce((a, x) => a + x.ops, 0), feit = ss.reduce((a, x) => a + x.feitosOps, 0), pr = ops ? Math.round(feit / ops * 100) : 0,
        and = ss.some(x => x.status === "andamento" || x.status === "pausada"), grs = [...new Set(ss.map(x => x.grupo || x.codigo))].sort((a, b) => a.localeCompare(b, "pt-BR", {numeric:true}));
      return `<div class="lib-pci"><span class="lib-pn">${i + 1}.${j + 1}</span><span class="lib-pt"><b>${esc(itemLabel(o.it))}</b><small>${grs.map(esc).join(", ")} · ${pr}% feito${and ? ` · <b class="ok-t">costurando agora</b>` : ""}</small></span>
        ${canWrite ? `<span class="lib-a"><button class="btn sm" data-itmv="${p.id}:${o.it.id}:-1" ${j === 0 ? "disabled" : ""} aria-label="Subir ${esc(itemLabel(o.it))}">↑</button><button class="btn sm" data-itmv="${p.id}:${o.it.id}:1" ${j === vis.length - 1 ? "disabled" : ""} aria-label="Descer ${esc(itemLabel(o.it))}">↓</button></span>` : ""}</div>`; }).join("")}</div>`; };
  return `<section class="panel lib ${ls.length ? "" : "vazio"}" style="margin-bottom:16px"><div class="ph2">${svg("phone")} Liberado para produção<span class="r">${dBRy(hojeKey())}</span></div>
    <p class="muted" style="margin:-4px 0 12px;font-size:12.5px">As costureiras só veem no app as sacolas destes pedidos, nesta ordem. O pedido liberado <b>continua no app nos dias seguintes até terminar</b>, sem precisar liberar de novo. ${ls.length ? "" : "<b style='color:var(--bad)'>Nenhum pedido liberado: o app das costureiras está vazio.</b>"}</p>
    <div class="lib-list">${ls.map(linha).join("")}</div>
    ${ags.length ? `<div class="lib-ag"><div class="lib-ag-t">${svg("cal")} Agendados</div>${ags.map(p => `<div class="lib-it"><span class="lib-n">${dBR(p.liberarEm).slice(0, 5)}</span><div class="lib-t" data-ped="${p.id}"><b>#${esc(p.numero)} · ${esc(prodCurto(p))}</b><span>${esc(cliName(p.clienteId))} · entra no app em ${dBR(p.liberarEm)} · entrega ${dBR(p.entrega)}</span></div>
      ${canWrite ? `<span class="lib-a"><input type="date" class="inp sm" value="${p.liberarEm}" min="${hojeKey()}" data-agdata="${p.id}" aria-label="Mudar a data de liberação do pedido #${esc(p.numero)}"><button class="btn sm" data-agja="${p.id}">Liberar agora</button><button class="btn sm" data-agx="${p.id}">Cancelar</button></span>` : ""}</div>`).join("")}</div>` : ""}
    ${canWrite ? `<div class="row" style="margin-top:${ls.length || ags.length ? 12 : 0}px;align-items:center;gap:8px">${cand.length ? `<span class="pick" style="padding-left:6px"><select id="lib-sel" aria-label="Pedido para liberar">${cand.map(p => `<option value="${p.id}">#${p.numero} · ${esc(cliName(p.clienteId))} · ${esc(prodCurto(p))} · entrega ${dBR(p.entrega)}</option>`).join("")}</select></span><label class="lib-quando"><span>para</span><input type="date" id="lib-data" class="inp" value="${hojeKey()}" min="${hojeKey()}" aria-label="Dia da liberação"></label><button class="btn pri" data-libadd="1">${svg("plus")} <span id="lib-btxt">Liberar para hoje</span></button>` : (list("pedidos").some(p => !pedConcluido(p.id)) ? `<span class="muted">Todos os pedidos abertos já estão liberados.</span>` : `<span class="muted">Nenhum pedido em aberto ainda.</span><button class="btn pri" data-act="novo-pedido">${svg("plus")} Criar o primeiro pedido</button>`)}
      ${!ls.length && repetir.length ? `<button class="btn" data-librep="1">Repetir os de ${dBR(ultDia)} (${repetir.map(p => "#" + p.numero).join(", ")})</button>` : ""}</div>` : ""}
    ${compacto ? "" : ""}</section>`;
}
function bindLiberados(){
  const ld = $("#lib-data"); if (ld) ld.addEventListener("input", () => { const t = $("#lib-btxt"); if (t) t.textContent = !ld.value || ld.value <= hojeKey() ? "Liberar para hoje" : `Agendar para ${dBR(ld.value)}`; });
  $$("[data-libadd]").forEach(b => b.addEventListener("click", async () => { const sel = $("#lib-sel"); if (!sel) return; const p = S.pedidos[sel.value], dia = ld && ld.value > hojeKey() ? ld.value : null;
    if (dia){ await agendarPedido(sel.value, dia); toast(`Pedido #${p.numero} agendado: entra no app das costureiras em ${dBR(dia)}.`); }
    else { await liberarPedido(sel.value); toast(`Pedido #${p.numero} liberado. As sacolas já aparecem no app das costureiras.`); } }));
  // muda a ordem das peças dentro do pedido (troca com a vizinha visível); o app das costureiras segue esta ordem
  $$("[data-itmv]").forEach(b => b.addEventListener("click", async () => { const [pid, iid, d] = b.dataset.itmv.split(":"), p = S.pedidos[pid]; if (!p || !Array.isArray(p.itens)) return;
    const its = p.itens.slice(), abertos = its.filter(it => { const ss = list("sacolas").filter(x => x.pedidoId === pid && x.item === it.id); return ss.length && !ss.every(x => x.status === "concluida"); });
    const j = abertos.findIndex(it => it.id === iid), viz = abertos[j + +d]; if (!viz) return;
    const a = its.findIndex(it => it.id === iid), c = its.findIndex(it => it.id === viz.id); [its[a], its[c]] = [its[c], its[a]];
    await patch("pedidos", pid, {itens:its}); auditarTxt(`Mudou a ordem das peças do pedido #${p.numero} no app`); toast("Ordem mudada. O app das costureiras já mostra assim."); }));
  $$("[data-agja]").forEach(b => b.addEventListener("click", async () => { await liberarPedido(b.dataset.agja); toast("Pedido liberado agora."); }));
  $$("[data-agx]").forEach(b => b.addEventListener("click", async () => { await patch("pedidos", b.dataset.agx, {liberarEm:null}); toast("Agendamento cancelado. O pedido volta para a lista de espera."); }));
  $$("[data-agdata]").forEach(i => i.addEventListener("change", () => setTimeout(async () => { if (!i.value) return; await agendarPedido(i.dataset.agdata, i.value); toast(i.value <= hojeKey() ? "Pedido liberado." : `Nova data: ${dBR(i.value)}.`); }, 0)));
  $$("[data-libtira]").forEach(b => b.addEventListener("click", () => { const p = S.pedidos[b.dataset.libtira], abertas = atvList().filter(a => a.pedidoId === b.dataset.libtira && (a.status === "andamento" || a.status === "pausada")).length;
    confirmar("Tirar o pedido da produção?", `As sacolas do pedido #${p.numero} somem do app das costureiras até você liberar de novo.${abertas ? ` Quem já está com uma atividade dele (${abertas}) continua vendo até concluir.` : ""}`, "Tirar da produção", async () => { await tirarPedido(b.dataset.libtira); toast("Pedido tirado da produção."); }); }));
  $$("[data-libmv]").forEach(b => b.addEventListener("click", () => { const [pid, d] = b.dataset.libmv.split(":"); moverPedido(pid, +d); }));
  $$("[data-librep]").forEach(b => b.addEventListener("click", async () => { const ontem = list("pedidos").filter(p => p.liberadoDia && p.liberadoDia < hojeKey() && pedAberto(p)), ult = ontem.reduce((m,p) => p.liberadoDia > m ? p.liberadoDia : m, "");
    for (const p of ontem.filter(p => p.liberadoDia === ult).sort((a,b) => (a.ordemDia||99) - (b.ordemDia||99))) await liberarPedido(p.id); toast("Pedidos liberados para hoje."); }));
}

/* ---------- Orçamentos ---------- */
const COND_PADRAO = "50% na aprovação e 50% na entrega";
const totOrc = o => { const sub = (o.itens||[]).reduce((a,i) => a + (+i.qtd||0) * (+i.valor||0), 0); return {sub, desc:+o.desconto||0, total:Math.max(0, sub - (+o.desconto||0)), pecas:(o.itens||[]).reduce((a,i) => a + (+i.qtd||0), 0)}; };
function orcSit(o){
  if (o.status === "aprovado") return ["ok","Aprovado"];
  if (o.status === "recusado") return ["bad","Recusado"];
  if (o.validade && diasAte(o.validade) < 0) return ["warn","Vencido"];
  if (o.status === "enviado") return ["acc","Enviado"];
  return ["idle","Rascunho"];
}
function vOrcamentos(){
  const all = list("orcamentos").sort((a,b) => cmpNum(b.numero, a.numero)), m0 = new Date(); m0.setDate(1); m0.setHours(0,0,0,0);
  const abertos = all.filter(o => o.status === "rascunho" || o.status === "enviado"), aprovMes = all.filter(o => o.status === "aprovado" && (o.aprovadoEm||0) >= m0.getTime());
  const dec90 = all.filter(o => (o.status === "aprovado" || o.status === "recusado") && (o.aprovadoEm || o.recusadoEm || 0) >= now() - 90*DAY), taxa = dec90.length ? dec90.filter(o => o.status === "aprovado").length / dec90.length : 0;
  const vencendo = abertos.filter(o => o.validade && diasAte(o.validade) >= 0 && diasAte(o.validade) <= 3);
  const soma = a => a.reduce((x,o) => x + totOrc(o).total, 0);
  const F = ui.orcF || "abertos", FS = [["abertos","Em aberto"],["aprovado","Aprovados"],["recusado","Recusados"],["todos","Todos"]];
  const vis = F === "todos" ? all : F === "abertos" ? abertos : all.filter(o => o.status === F);
  return {title:"Orçamentos", sub:"Propostas para clientes · aprovado vira pedido com sacolas", right: canWrite ? `<button class="btn pri" data-act="novo-orc">${svg("plus")} Novo orçamento</button>` : "", body:`
  <div class="kpis k4">${kpi("file","acc","Em aberto", brl(soma(abertos)), `${abertos.length} ${plural(abertos.length,"orçamento","orçamentos")}`)}${kpi("checkc","ok","Aprovados no mês", brl(soma(aprovMes)), `${aprovMes.length} ${plural(aprovMes.length,"orçamento","orçamentos")}`)}${kpi("trend","acc","Taxa de aprovação", Math.round(taxa*100) + "%", "últimos 90 dias")}${kpi("cal","warn","Vencendo em 3 dias", `${vencendo.length}`, vencendo.length ? "faça contato com o cliente" : "nenhum")}</div>
  <section class="panel"><div class="row" style="margin-bottom:16px;align-items:center"><div class="seg" role="group" aria-label="Filtro">${FS.map(([k,l]) => `<button data-orcf="${k}" class="${F===k?"on":""}">${l}</button>`).join("")}</div></div>
  <div class="tbl-wrap"><table><thead><tr><th>Nº</th><th>Cliente</th><th>Itens</th><th class="r">Peças</th><th class="r">Valor</th><th>Criado</th><th>Validade</th><th>Situação</th></tr></thead><tbody>
    ${vis.map(o => { const t = totOrc(o), [k,st] = orcSit(o); return `<tr class="click" data-orc="${o.id}"><td class="num"><b>${o.numero}</b></td><td class="nw">${esc(cliName(o.clienteId))}</td><td>${esc((o.itens||[]).map(i => i.produto).filter((x,i,a) => a.indexOf(x) === i).join(", "))}</td><td class="r num">${fmtN(t.pecas)}</td><td class="r num"><b>${brl(t.total)}</b></td><td class="num">${dBR(dayKey(o.criado))}</td><td class="num">${o.validade ? dBR(o.validade) : "—"}</td><td>${pill(k,st)}${o.status === "aprovado" && (o.pedidoIds||[]).length ? ` <span class="muted" style="font-size:12px">${o.pedidoIds.map(pid => "#" + ((S.pedidos[pid]||{}).numero||"?")).join(", ")}</span>` : ""}</td></tr>`; }).join("") || `<tr><td colspan="8" class="muted">${F === "abertos" ? "Nenhum orçamento em aberto. Crie um em “Novo orçamento”." : "Nenhum orçamento neste filtro."}</td></tr>`}
  </tbody></table></div></section>`};
}
function linhaItem(i, idx){
  return `<tr data-it="${idx}"><td><input class="ti" data-f="produto" list="dl-prod" value="${esc(i.produto||"")}" placeholder="Ex.: Camiseta básica" required></td><td><input class="ti" data-f="descricao" value="${esc(i.descricao||"")}" placeholder="Tecido, cor, detalhes"></td>
    <td><input class="ti r num" data-f="qtd" type="number" min="1" step="1" value="${i.qtd||""}" required style="width:84px"></td><td><input class="ti r num" data-f="valor" type="number" min="0" step="0.01" value="${i.valor||""}" required style="width:96px"></td>
    <td class="r num nw" data-tot>${brl((+i.qtd||0)*(+i.valor||0))}</td><td class="r"><button type="button" class="btn sm" data-rmit="${idx}" aria-label="Remover item">${svg("trash")}</button></td></tr>`;
}
function modalOrcEditar(oid, base){
  const o0 = oid ? S.orcamentos[oid] : base || null, cl = list("clientes").sort((a,b) => a.nome.localeCompare(b.nome));
  const d = o0 ? JSON.parse(JSON.stringify(o0)) : {numero:nextNum("orcamentos","numero",100), clienteId:null, validade:dayKey(now() + (S.config.orcValidade||15)*DAY), prazoDias:S.config.orcPrazo||20, condicoes:S.config.orcCondicoes||COND_PADRAO, itens:[{produto:"", descricao:"", qtd:"", valor:""}], desconto:0, obs:""};
  const prods = [...new Set(list("pedidos").map(p => p.produto).concat(list("orcamentos").flatMap(o => (o.itens||[]).map(i => i.produto))).filter(Boolean))].sort();
  const precoDe = nome => { const ult = list("orcamentos").sort((a,b) => b.criado - a.criado).flatMap(o => o.itens||[]).find(i => i.produto === nome); return ult ? ult.valor : null; };
  $("#modal").innerHTML = `<div class="scrim" data-close="1"><div class="modal wide" role="dialog" aria-modal="true" aria-labelledby="oe-t" style="max-width:920px"><h3 id="oe-t">${oid ? "Editar orçamento " + d.numero : "Novo orçamento"}</h3>
    <form id="f-orc" style="display:grid;gap:12px">
      <div class="row"><label class="fld" style="flex:0 1 110px"><span>Número</span><input id="oe-num" type="number" value="${d.numero}" required></label>
        <label class="fld"><span>Cliente</span><input id="oe-cli" list="dl-cli" value="${esc(d.clienteId ? cliName(d.clienteId) : "")}" required placeholder="Nome do cliente" autocomplete="off"></label><datalist id="dl-cli">${cl.map(c => `<option value="${esc(c.nome)}">`).join("")}</datalist>
        <label class="fld" style="flex:0 1 170px"><span>Telefone / WhatsApp</span><input id="oe-tel" value="${esc(d.clienteId ? (S.clientes[d.clienteId]||{}).telefone||"" : "")}" placeholder="(49) 9…"></label></div>
      <datalist id="dl-prod">${prods.map(x => `<option value="${esc(x)}">`).join("")}</datalist>
      <div class="tbl-wrap"><table class="orc-it"><thead><tr><th>Produto</th><th>Descrição</th><th class="r">Qtd</th><th class="r">Valor unit.</th><th class="r">Total</th><th></th></tr></thead><tbody id="oe-its">${d.itens.map(linhaItem).join("")}</tbody></table></div>
      <div><button type="button" class="btn sm" id="oe-add">${svg("plus")} Adicionar item</button></div>
      <div class="row"><label class="fld" style="flex:0 1 150px"><span>Desconto (R$)</span><input id="oe-desc" type="number" min="0" step="0.01" value="${d.desconto||""}" placeholder="0,00"></label>
        <label class="fld" style="flex:0 1 170px"><span>Validade</span><input id="oe-val" type="date" value="${d.validade||""}"></label>
        <label class="fld" style="flex:0 1 170px"><span>Prazo de entrega (dias)</span><input id="oe-pz" type="number" min="1" value="${d.prazoDias||20}"></label>
        <div class="orc-total"><span>Total</span><b class="num" id="oe-tot">—</b><small class="muted num" id="oe-pc"></small></div></div>
      <label class="fld"><span>Condições de pagamento</span><input id="oe-cond" value="${esc(d.condicoes||"")}"></label>
      <label class="fld"><span>Observações (aparecem no PDF)</span><textarea id="oe-obs" rows="2">${esc(d.obs||"")}</textarea></label>
      <div class="acts"><button type="button" class="btn" data-close="1">Cancelar</button><button class="btn pri">${svg("check")} Salvar orçamento</button></div></form></div></div>`;
  const tb = $("#oe-its");
  const ler = () => [...tb.querySelectorAll("tr")].map(tr => { const g = f => tr.querySelector(`[data-f="${f}"]`).value; return {produto:g("produto").trim(), descricao:g("descricao").trim(), qtd:+g("qtd")||0, valor:+g("valor")||0}; });
  const recalc = () => { const its = ler(); tb.querySelectorAll("tr").forEach((tr,i) => tr.querySelector("[data-tot]").textContent = brl(its[i].qtd * its[i].valor));
    const t = totOrc({itens:its, desconto:+$("#oe-desc").value||0}); $("#oe-tot").textContent = brl(t.total); $("#oe-pc").textContent = fmtN(t.pecas) + " peças"; };
  const ligar = () => { tb.querySelectorAll("input").forEach(i => { i.oninput = recalc; });
    tb.querySelectorAll('[data-f="produto"]').forEach(i => i.onchange = () => { const v = i.closest("tr").querySelector('[data-f="valor"]'); if (!v.value){ const pr = precoDe(i.value.trim()); if (pr){ v.value = pr; recalc(); } } });
    tb.querySelectorAll("[data-rmit]").forEach(b => b.onclick = () => { if (tb.children.length > 1){ b.closest("tr").remove(); recalc(); } }); };
  $("#oe-add").addEventListener("click", () => { tb.insertAdjacentHTML("beforeend", linhaItem({}, tb.children.length)); ligar(); tb.lastElementChild.querySelector("input").focus(); });
  $("#oe-desc").addEventListener("input", recalc);
  $("#oe-cli").addEventListener("change", () => { const c = list("clientes").find(c => c.nome.toLowerCase() === $("#oe-cli").value.trim().toLowerCase()); if (c && !$("#oe-tel").value) $("#oe-tel").value = c.telefone || ""; });
  ligar(); recalc();
  $("#f-orc").addEventListener("submit", async e => { e.preventDefault();
    const itens = ler().filter(i => i.produto && i.qtd > 0); if (!itens.length){ toast("Coloque pelo menos um item com quantidade."); return; }
    const nome = $("#oe-cli").value.trim(), tel = $("#oe-tel").value.trim(), num = +$("#oe-num").value;
    if (list("orcamentos").some(x => x.numero === num && x.id !== oid)){ toast(`Já existe o orçamento ${num}. Use outro número.`); return; }
    const vals = {numero:num, itens, desconto:+$("#oe-desc").value||0, validade:$("#oe-val").value, prazoDias:+$("#oe-pz").value||20, condicoes:$("#oe-cond").value.trim(), obs:$("#oe-obs").value.trim()};
    closeModal();
    const cid = await clientePorNome(nome, {telefone:tel});
    if (tel && S.clientes[cid] && S.clientes[cid].telefone !== tel) await patch("clientes", cid, {telefone:tel});
    const id = oid || uid();
    await put("orcamentos", id, Object.assign({}, o0 && oid ? o0 : {status:"rascunho", criado:now(), pedidoIds:[]}, vals, {clienteId:cid}));
    if (route() !== "orcamentos") location.hash = "orcamentos";
    toast(oid ? "Orçamento atualizado." : `Orçamento ${num} criado. Agora é só gerar o PDF ou mandar no WhatsApp.`); modalOrcVer(id); });
  bindClose();
}
function modalOrcVer(oid){
  const o = list("orcamentos").find(x => x.id === oid); if (!o) return; const t = totOrc(o), [k,st] = orcSit(o), c = S.clientes[o.clienteId] || {}, aberto = o.status === "rascunho" || o.status === "enviado";
  const linha = (tm, txt) => tm ? `<div><span class="rg"></span><time class="num">${dBR(dayKey(tm))} ${hm(tm)}</time><span>${txt}</span></div>` : "";
  $("#modal").innerHTML = `<div class="scrim" data-close="1"><div class="modal wide" role="dialog" aria-modal="true" aria-labelledby="ov-t" style="max-width:860px">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><h3 id="ov-t" style="margin:0">Orçamento ${o.numero}</h3>${pill(k,st)}</div>
    <p class="muted" style="margin:2px 0 14px">${esc(c.nome||"—")}${c.telefone ? " · " + esc(c.telefone) : ""} · criado em ${dBRy(dayKey(o.criado))}${o.validade ? " · válido até " + dBRy(o.validade) : ""}</p>
    <div class="tbl-wrap"><table><thead><tr><th>Produto</th><th>Descrição</th><th class="r">Qtd</th><th class="r">Valor unit.</th><th class="r">Total</th></tr></thead><tbody>${o.itens.map(i => `<tr><td><b style="font-weight:600">${esc(i.produto)}</b></td><td class="muted">${esc(i.descricao||"")}</td><td class="r num">${fmtN(i.qtd)}</td><td class="r num">${brl(i.valor)}</td><td class="r num">${brl(i.qtd*i.valor)}</td></tr>`).join("")}
      ${t.desc ? `<tr><td colspan="4" class="r muted">Desconto</td><td class="r num money-neg">− ${brl(t.desc)}</td></tr>` : ""}<tr><td colspan="2"><b>Total</b></td><td class="r num"><b>${fmtN(t.pecas)}</b></td><td></td><td class="r num"><b style="font-size:16px">${brl(t.total)}</b></td></tr></tbody></table></div>
    <div class="row" style="margin-top:12px;gap:24px;font-size:13px"><span><span class="muted">Pagamento:</span> ${esc(o.condicoes||"—")}</span><span><span class="muted">Entrega:</span> ${o.prazoDias||"—"} dias após aprovação</span></div>
    ${o.obs ? `<p style="margin:8px 0 0;font-size:13px"><span class="muted">Observações:</span> ${esc(o.obs)}</p>` : ""}
    ${o.status === "aprovado" ? `<div class="ph2" style="margin:16px 0 8px">Pedidos gerados</div><div class="tbl-wrap"><table><thead><tr><th>Pedido</th><th>Produto</th><th class="r">Peças</th><th>Entrega</th><th>Andamento</th><th>Situação</th></tr></thead><tbody>${(o.pedidoIds||[]).map(pid => S.pedidos[pid] ? Object.assign({id:pid}, S.pedidos[pid]) : null).filter(Boolean).map(p => { const [pk,pt,pic] = pedSit(p), pr = Math.round(pedProg(p.id)*100); return `<tr class="click" data-ped="${p.id}"><td class="num"><b>#${p.numero}</b></td><td>${esc(prodCurto(p))}</td><td class="r num">${p.pecas}</td><td class="num">${dBR(p.entrega)}</td><td><div class="prog"><div class="bar"><i style="width:${pr}%"></i></div><span class="num">${pr}%</span></div></td><td>${pill(pk,pt,pic)}</td></tr>`; }).join("") || '<tr><td colspan="6" class="muted">Os pedidos deste orçamento foram apagados.</td></tr>'}</tbody></table></div>` : ""}
    ${o.status === "recusado" && o.motivoRecusa ? `<p style="margin:12px 0 0;font-size:13px"><span class="muted">Motivo da recusa:</span> ${esc(o.motivoRecusa)}</p>` : ""}
    <div class="tl" style="margin-top:14px">${linha(o.criado,"Criado")}${linha(o.enviadoEm,"Enviado ao cliente")}${linha(o.aprovadoEm,"Aprovado · pedidos criados")}${linha(o.recusadoEm,"Recusado")}</div>
    <div class="acts" style="flex-wrap:wrap">
      ${canWrite ? `<button class="btn bad" data-oa="del" style="margin-right:auto">${svg("trash")}</button>` : ""}
      <button class="btn" data-oa="pdf">${svg("file")} PDF</button><button class="btn" data-oa="zap">${svg("phone")} WhatsApp</button>
      ${canWrite ? `<button class="btn" data-oa="dup">Duplicar</button>${aberto ? `<button class="btn" data-oa="edit">Editar</button>${o.status === "rascunho" ? `<button class="btn" data-oa="env">Marcar enviado</button>` : ""}<button class="btn bad" data-oa="rec">Recusado</button><button class="btn pri" data-oa="apr">${svg("check")} Aprovar e criar pedidos</button>` : ""}` : ""}</div></div></div>`;
  bindRowsIn($("#modal"));
  $$("[data-oa]").forEach(b => b.addEventListener("click", async () => { const a = b.dataset.oa;
    if (a === "pdf") return orcPdf(o);
    if (a === "zap") return orcZap(o);
    if (a === "edit") return modalOrcEditar(oid);
    if (a === "dup"){ const n = Object.assign({}, o, {numero:nextNum("orcamentos","numero",100), validade:dayKey(now() + (S.config.orcValidade||15)*DAY)}); ["id","status","enviadoEm","aprovadoEm","recusadoEm","motivoRecusa","pedidoIds","criado"].forEach(x => delete n[x]); return modalOrcEditar(null, n); }
    if (a === "env"){ await patch("orcamentos", oid, {status:"enviado", enviadoEm:now()}); toast("Marcado como enviado."); return modalOrcVer(oid); }
    if (a === "rec") return modalOrcRecusa(oid);
    if (a === "apr") return modalOrcAprovar(oid);
    if (a === "del") confirmar("Excluir orçamento?", o.status === "aprovado" ? `O orçamento ${o.numero} será apagado. Os pedidos criados por ele continuam.` : `O orçamento ${o.numero} será apagado.`, "Excluir", () => del("orcamentos", oid), true);
  }));
  bindClose();
}
function modalOrcRecusa(oid){
  const o = S.orcamentos[oid];
  $("#modal").innerHTML = `<div class="scrim" data-close="1"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="or-t"><h3 id="or-t">Orçamento ${o.numero} recusado</h3>
    <form id="f-rec" style="display:grid;gap:12px"><label class="fld"><span>Motivo (opcional)</span><select id="or-m"><option value="">—</option>${["Preço","Prazo de entrega","Fechou com outra confecção","Desistiu do pedido","Sem retorno do cliente","Outro"].map(x => `<option>${x}</option>`).join("")}</select></label>
    <div class="acts"><button type="button" class="btn" data-close="1">Cancelar</button><button class="btn bad">Marcar como recusado</button></div></form></div></div>`;
  $("#f-rec").addEventListener("submit", async e => { e.preventDefault(); const m = $("#or-m").value; closeModal(); await patch("orcamentos", oid, {status:"recusado", recusadoEm:now(), motivoRecusa:m}); toast("Orçamento marcado como recusado."); });
  bindClose();
}
function modalOrcAprovar(oid){
  const o = S.orcamentos[oid], t = totOrc(o), ent = dayKey(now() + (o.prazoDias||20)*DAY), ps = S.config.pecasSacola || 49;
  let n = nextNum("pedidos","numero",1000);
  $("#modal").innerHTML = `<div class="scrim" data-close="1"><div class="modal wide" role="dialog" aria-modal="true" aria-labelledby="oa-t"><h3 id="oa-t">Aprovar orçamento ${o.numero}</h3>
    <p class="muted" style="margin:0 0 12px">O orçamento vira um pedido. Cada item vira uma peça do pedido, com as próprias sacolas e as atividades do tipo dela.</p>
    <form id="f-apr" style="display:grid;gap:12px"><div class="tbl-wrap"><table><thead><tr><th>Pedido</th><th>Produto</th><th class="r">Peças</th><th class="r">Sacolas</th></tr></thead><tbody>${o.itens.map((i,x) => `<tr><td class="num"><b>#${n}</b></td><td>${esc(i.produto)}${i.descricao ? ` <span class="muted">· ${esc(i.descricao)}</span>` : ""}</td><td class="r num">${fmtN(i.qtd)}</td><td class="r num" data-ns="${x}">${Math.ceil(i.qtd/ps)}</td></tr>`).join("")}</tbody></table></div>
      <div class="row"><label class="fld" style="flex:0 1 190px"><span>Entrega dos pedidos</span><input id="oa-ent" type="date" value="${ent}" required></label><label class="fld" style="flex:0 1 160px"><span>Peças por sacola</span><input id="oa-ps" type="number" min="1" value="${ps}" required></label></div>
      <label style="display:flex;gap:8px;align-items:center;font-size:13.5px"><input type="checkbox" id="oa-lib"> Liberar já para produção (aparece no app das costureiras)</label>
      <label style="display:flex;gap:8px;align-items:center;font-size:13.5px"><input type="checkbox" id="oa-fin" checked> Lançar ${brl(t.total)} em Contas a receber</label>
      <div class="row" id="oa-parc" style="gap:10px"><label class="fld" style="flex:0 1 190px"><span>1ª parcela (vencimento)</span><input id="oa-v1" type="date" value="${dayKey(now())}"></label><label class="fld" style="flex:0 1 120px"><span>% da 1ª</span><input id="oa-p1" type="number" min="0" max="100" value="${/50%/.test(o.condicoes||"") ? 50 : 100}"></label><label class="fld" style="flex:0 1 190px"><span>2ª parcela (vencimento)</span><input id="oa-v2" type="date" value="${ent}"></label></div>
      <div class="acts"><button type="button" class="btn" data-close="1">Cancelar</button><button class="btn pri">${svg("check")} Aprovar e criar o pedido #${n}</button></div></form></div></div>`;
  $("#oa-ps").addEventListener("input", () => { const v = Math.max(1, +$("#oa-ps").value||1); o.itens.forEach((i,x) => $(`[data-ns="${x}"]`).textContent = Math.ceil(i.qtd/v)); });
  $("#oa-fin").addEventListener("change", () => $("#oa-parc").style.display = $("#oa-fin").checked ? "" : "none");
  $("#f-apr").addEventListener("submit", async e => { e.preventDefault();
    const libHoje = $("#oa-lib").checked, entrega = $("#oa-ent").value, porSacola = +$("#oa-ps").value || ps, fin = $("#oa-fin").checked, p1 = Math.min(100, Math.max(0, +$("#oa-p1").value || 0)), v1 = $("#oa-v1").value, v2 = $("#oa-v2").value;
    closeModal(); toast("Criando pedidos e sacolas…");
    const pids = [await criarPedido({clienteId:o.clienteId, entrega, orcamentoId:oid, valor:t.total, itens:o.itens.map(i => ({modelo:i.produto + (i.descricao ? " · " + i.descricao : ""), cor:"", tipo:tipoDe(i.produto), pecas:+i.qtd, porSacola, preco:+i.valor || 0}))})];
    await patch("orcamentos", oid, {status:"aprovado", aprovadoEm:now(), pedidoIds:pids});
    if (libHoje) for (const pid of pids) await liberarPedido(pid);
    if (fin && t.total > 0){ const nums = pids.map(pid => "#" + S.pedidos[pid].numero).join(", "), base = {tipo:"receber", parte:cliName(o.clienteId), categoria:"Venda de pedido", pago:false, pagoEm:null, criado:now(), orcamentoId:oid};
      const a = Math.round(t.total * p1) / 100, b = Math.round((t.total - a) * 100) / 100;
      if (a > 0) await put("lancamentos", uid(), Object.assign({}, base, {descricao:`Orçamento ${o.numero} · ${b > 0 ? "1ª parcela · " : ""}pedido ${nums}`, valor:a, vencimento:v1 || entrega}));
      if (b > 0) await put("lancamentos", uid(), Object.assign({}, base, {descricao:`Orçamento ${o.numero} · ${a > 0 ? "2ª parcela · " : ""}pedido ${nums}`, valor:b, vencimento:v2 || entrega})); }
    toast(`Aprovado! Pedido #${S.pedidos[pids[0]] ? S.pedidos[pids[0]].numero : ""} criado com as sacolas de cada peça.`); modalOrcVer(oid); });
  bindClose();
}
function orcTexto(o){
  const t = totOrc(o), emp = empNome();
  return `Olá! Segue o orçamento ${o.numero} de ${emp}:\n\n` + o.itens.map(i => `• ${i.produto}${i.descricao ? " (" + i.descricao + ")" : ""}: ${fmtN(i.qtd)} peças × ${brl(i.valor)} = ${brl(i.qtd*i.valor)}`).join("\n") +
    (t.desc ? `\nDesconto: − ${brl(t.desc)}` : "") + `\n\n*Total: ${brl(t.total)}*\nPagamento: ${o.condicoes||"a combinar"}\nEntrega: ${o.prazoDias||20} dias após a aprovação` + (o.validade ? `\nVálido até ${dBRy(o.validade)}` : "") + (o.obs ? `\n\n${o.obs}` : "") + `\n\nQualquer dúvida, estamos à disposição.`;
}
function orcZap(o){
  const tel = ((S.clientes[o.clienteId]||{}).telefone || "").replace(/\D/g,""), num = tel ? (tel.length <= 11 ? "55" + tel : tel) : "";
  window.open(`https://wa.me/${num}?text=${encodeURIComponent(orcTexto(o))}`, "_blank", "noopener");
  if (o.status === "rascunho" && canWrite) patch("orcamentos", o.id, {status:"enviado", enviadoEm:now()});
}
async function orcPdf(o){
  try { await loadLib("https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"); } catch(e){ toast("Não consegui carregar o gerador de PDF. Verifique a conexão."); return; }
  const emp = S.config.empresa || {}, c = S.clientes[o.clienteId] || {}, t = totOrc(o);
  const doc = new window.jspdf.jsPDF({unit:"mm", format:"a4"}), W = 210, M = 16; let y;
  doc.setFillColor(10,26,51); doc.rect(0,0,W,30,"F"); doc.setTextColor(255,255,255); doc.setFont("helvetica","bold"); doc.setFontSize(16); doc.text(empNome(), M, 14);
  doc.setFont("helvetica","normal"); doc.setFontSize(8.5); doc.text([emp.doc, emp.telefone, emp.email, emp.cidade].filter(Boolean).join("  ·  "), M, 21);
  doc.setFont("helvetica","bold"); doc.setFontSize(13); doc.text("ORÇAMENTO Nº " + o.numero, W-M, 14, {align:"right"}); doc.setFont("helvetica","normal"); doc.setFontSize(8.5); doc.text("Emitido em " + dBRy(dayKey(o.criado)) + (o.validade ? "  ·  Válido até " + dBRy(o.validade) : ""), W-M, 21, {align:"right"});
  y = 42; doc.setTextColor(110,122,140); doc.setFontSize(8.5); doc.text("CLIENTE", M, y); y += 5; doc.setTextColor(13,27,51); doc.setFont("helvetica","bold"); doc.setFontSize(12); doc.text(c.nome || "—", M, y);
  doc.setFont("helvetica","normal"); doc.setFontSize(9); const cl2 = [c.contato, c.telefone, c.cidade].filter(Boolean).join("  ·  "); if (cl2){ y += 5; doc.text(cl2, M, y); }
  y += 10; const cols = [["Produto",62],["Descrição",52],["Qtd",18],["Valor unit.",23],["Total",23]], tw = W-2*M;
  const head = () => { doc.setFillColor(29,95,224); doc.rect(M, y, tw, 8, "F"); doc.setTextColor(255,255,255); doc.setFont("helvetica","bold"); doc.setFontSize(8.5); let x = M; cols.forEach(([h,w],i) => { doc.text(h, i >= 2 ? x+w-2 : x+2, y+5.4, {align: i >= 2 ? "right" : "left"}); x += w; }); y += 8; doc.setFont("helvetica","normal"); };
  head();
  o.itens.forEach((i, ri) => { const dl = doc.splitTextToSize(i.descricao || "", 50), pl = doc.splitTextToSize(i.produto, 60), h = Math.max(7, 4 + 4*Math.max(dl.length, pl.length));
    if (y + h > 260){ doc.addPage(); y = 16; head(); }
    if (ri % 2){ doc.setFillColor(244,247,252); doc.rect(M, y, tw, h, "F"); }
    doc.setTextColor(13,27,51); doc.setFontSize(9); let x = M; doc.text(pl, x+2, y+4.8); x += 62; doc.setTextColor(90,100,120); doc.text(dl, x+2, y+4.8); x += 52; doc.setTextColor(13,27,51);
    doc.text(fmtN(i.qtd), x+18-2, y+4.8, {align:"right"}); x += 18; doc.text(brl(i.valor), x+23-2, y+4.8, {align:"right"}); x += 23; doc.text(brl(i.qtd*i.valor), x+23-2, y+4.8, {align:"right"}); y += h; });
  doc.setDrawColor(226,232,242); doc.line(M, y+1, W-M, y+1); y += 7;
  const tot = (l, v, b) => { doc.setFont("helvetica", b ? "bold" : "normal"); doc.setFontSize(b ? 12 : 9.5); doc.setTextColor(b ? 13 : 90, b ? 27 : 100, b ? 51 : 120); doc.text(l, W-M-50, y); doc.text(v, W-M, y, {align:"right"}); y += b ? 8 : 6; };
  tot("Peças", fmtN(t.pecas)); if (t.desc){ tot("Subtotal", brl(t.sub)); tot("Desconto", "− " + brl(t.desc)); } tot("Total", brl(t.total), true);
  y += 4; doc.setFont("helvetica","normal"); doc.setFontSize(9.5); doc.setTextColor(13,27,51);
  [["Condições de pagamento", o.condicoes || "A combinar"], ["Prazo de entrega", (o.prazoDias||20) + " dias após a aprovação"], ["Observações", o.obs]].filter(x => x[1]).forEach(([l,v]) => { if (y > 255){ doc.addPage(); y = 20; }
    doc.setFont("helvetica","bold"); doc.text(l, M, y); doc.setFont("helvetica","normal"); const ls = doc.splitTextToSize(v, tw); doc.text(ls, M, y+5); y += 7 + 5*ls.length; });
  if (y > 250){ doc.addPage(); y = 30; } y = Math.max(y + 14, 250);
  doc.setDrawColor(140,150,165); doc.line(M, y, M+75, y); doc.line(W-M-75, y, W-M, y); doc.setFontSize(8.5); doc.setTextColor(110,122,140); doc.text("Aprovação do cliente", M, y+5); doc.text("Data", W-M-75, y+5);
  const np = doc.getNumberOfPages(); for (let i = 1; i <= np; i++){ doc.setPage(i); doc.setFontSize(7.5); doc.setTextColor(150,158,172); doc.text("Orçamento " + o.numero + " · " + (emp.nome || ""), M, 289); doc.text(i + " / " + np, W-M, 289, {align:"right"}); }
  await salvar(`orcamento-${o.numero}-${(c.nome||"cliente").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[^a-z0-9]+/g,"-")}.pdf`, doc.output("arraybuffer"));
}

/* ---------- Clientes ---------- */
function vClientes(){
  const cl = list("clientes").sort((a,b) => a.nome.localeCompare(b.nome));
  const rows = cl.map(c => { const ps = list("pedidos").filter(p => p.clienteId === c.id), ab = ps.filter(p => !pedConcluido(p.id)), ult = ps.sort((a,b) => b.criado - a.criado)[0];
    return `<tr class="click" data-cli="${c.id}"><td><b style="font-weight:600">${esc(c.nome)}</b><small>${esc(c.cidade||"")}</small></td><td>${esc(c.contato||"—")}</td><td class="num nw">${esc(c.telefone||"—")}</td><td class="r num">${ps.length}</td><td class="r num">${ab.length}</td><td class="num">${ult ? "#" + ult.numero + " · " + dBR(dayKey(ult.criado)) : "—"}</td><td>${ab.some(p => diasAte(p.entrega) < 0) ? pill("bad","Pedido atrasado") : ab.length ? pill("ok","Em produção") : pill("idle","Sem pedidos abertos")}</td></tr>`; }).join("");
  return {title:"Clientes", sub:"Cadastro de clientes e histórico de pedidos", right:canWrite?`<button class="btn pri" data-act="novo-cli">${svg("plus")} Novo cliente</button>`:"", body:`
  <section class="panel"><div class="tbl-wrap"><table><thead><tr><th>Cliente</th><th>Contato</th><th>Telefone</th><th class="r">Pedidos</th><th class="r">Em aberto</th><th>Último pedido</th><th>Situação</th></tr></thead><tbody>${rows || '<tr><td colspan="7" class="muted">Nenhum cliente cadastrado.</td></tr>'}</tbody></table></div></section>`};
}
function modalCliente(cid){
  const c = cid ? S.clientes[cid] : {nome:"", contato:"", telefone:"", cidade:""}; const ps = cid ? list("pedidos").filter(p => p.clienteId === cid).sort((a,b) => cmpNum(b.numero, a.numero)) : [];
  $("#modal").innerHTML = `<div class="scrim" data-close="1"><div class="modal wide" role="dialog" aria-modal="true" aria-labelledby="cl-t"><h3 id="cl-t">${cid ? esc(c.nome) : "Novo cliente"}</h3>
    <form id="f-cli" style="display:grid;gap:12px"><div class="row"><label class="fld"><span>Nome</span><input id="cl-n" value="${esc(c.nome)}" required ${canWrite?"":"disabled"}></label><label class="fld"><span>Contato</span><input id="cl-c" value="${esc(c.contato)}" ${canWrite?"":"disabled"}></label></div>
      <div class="row"><label class="fld"><span>Telefone</span><input id="cl-t2" value="${esc(c.telefone)}" ${canWrite?"":"disabled"}></label><label class="fld"><span>Cidade</span><input id="cl-ci" value="${esc(c.cidade)}" ${canWrite?"":"disabled"}></label></div>
      ${cid ? `<div class="ph2" style="margin:6px 0 0">Histórico de pedidos</div><div class="tbl-wrap"><table><thead><tr><th>Pedido</th><th>Produto</th><th class="r">Peças</th><th>Entrega</th><th>Andamento</th><th>Situação</th></tr></thead><tbody>${ps.map(p => { const [k,t,ic] = pedSit(p), pr = Math.round(pedProg(p.id)*100); return `<tr class="click" data-ped="${p.id}"><td class="num"><b>#${p.numero}</b></td><td>${esc(prodCurto(p))}</td><td class="r num">${p.pecas}</td><td class="num">${dBR(p.entrega)}</td><td><div class="prog"><div class="bar"><i style="width:${pr}%"></i></div><span class="num">${pr}%</span></div></td><td>${pill(k,t,ic)}</td></tr>`; }).join("") || '<tr><td colspan="6" class="muted">Sem pedidos.</td></tr>'}</tbody></table></div>` : ""}
      <div class="acts">${cid && canWrite && !ps.length ? `<button type="button" class="btn bad" id="cl-del">${svg("trash")} Excluir</button>` : ""}<button type="button" class="btn" data-close="1">Fechar</button>${canWrite?'<button class="btn pri">Salvar</button>':""}</div></form></div></div>`;
  bindRowsIn($("#modal"));
  $("#f-cli").addEventListener("submit", e => { e.preventDefault(); const d = {nome:$("#cl-n").value.trim(), contato:$("#cl-c").value.trim(), telefone:$("#cl-t2").value.trim(), cidade:$("#cl-ci").value.trim(), criado:c.criado||now()}; if (!d.nome) return; put("clientes", cid || uid(), d); closeModal(); toast("Cliente salvo."); });
  const dl = $("#cl-del"); if (dl) dl.addEventListener("click", () => { closeModal(); del("clientes", cid); });
  bindClose();
}

/* ---------- Financeiro ---------- */
const brl = v => (v||0).toLocaleString("pt-BR", {style:"currency", currency:"BRL"});
function lancSit(l){ if (l.pago) return ["ok", l.tipo === "pagar" ? "Pago" : "Recebido"]; const d = diasAte(l.vencimento); if (d < 0) return ["bad","Vencido"]; if (d <= 3) return ["warn", d === 0 ? "Vence hoje" : `Vence em ${d} ${d===1?"dia":"dias"}`]; return ["acc","Em aberto"]; }
function vFinLista(tipo){
  const pagar = tipo === "pagar";
  let ls = list("lancamentos").filter(l => l.tipo === tipo).sort((a,b) => (a.pago - b.pago) || a.vencimento.localeCompare(b.vencimento));
  const aberto = ls.filter(l => !l.pago), venc = aberto.filter(l => diasAte(l.vencimento) < 0), m0 = new Date(); m0.setDate(1); m0.setHours(0,0,0,0);
  const pagosMes = ls.filter(l => l.pago && (l.pagoEm||0) >= m0.getTime()), prox = aberto.filter(l => { const d = diasAte(l.vencimento); return d >= 0 && d <= 7; });
  if (ui.finSt) ls = ls.filter(l => lancSit(l)[1].startsWith(ui.finSt) || (ui.finSt === "Em aberto" && !l.pago));
  const soma = a => a.reduce((x,l) => x + l.valor, 0);
  return {title: pagar ? "Contas a Pagar" : "Contas a Receber", mtitle:"Financeiro", sub: pagar ? "Despesas, fornecedores e vencimentos" : "Recebimentos de clientes e vencimentos", right: canWrite ? `<button class="btn pri" data-act="${pagar?"nova-despesa":"novo-receb"}">${svg("plus")} ${pagar?"Lançar despesa":"Registrar recebimento"}</button>` : "", body:`
  <div class="kpis k4">${kpi(pagar?"down":"trend", pagar?"bad":"ok", "Em aberto", brl(soma(aberto)), `${aberto.length} ${plural(aberto.length,"lançamento","lançamentos")}`)}${kpi("alert","bad","Vencidos", brl(soma(venc)), `${venc.length} ${plural(venc.length,"conta","contas")}`)}${kpi("cal","warn","Próximos 7 dias", brl(soma(prox)), `${prox.length} ${plural(prox.length,"conta","contas")}`)}${kpi("checkc","ok", pagar?"Pago no mês":"Recebido no mês", brl(soma(pagosMes)))}</div>
  <section class="panel"><div class="row" style="margin-bottom:16px;align-items:center"><span class="pick" style="padding-left:6px"><select id="f-finst" aria-label="Status"><option value="">Todos</option>${["Em aberto","Vencido",pagar?"Pago":"Recebido"].map(x => `<option ${ui.finSt===x?"selected":""}>${x}</option>`).join("")}</select></span></div>
  <div class="tbl-wrap"><table><thead><tr><th>Vencimento</th><th>Descrição</th><th>${pagar?"Fornecedor":"Cliente"}</th><th>Categoria</th><th class="r">Valor</th><th>Status</th><th class="r">Ações</th></tr></thead><tbody>
    ${ls.map(l => { const [k,t] = lancSit(l); return `<tr><td class="num">${dBR(l.vencimento)}</td><td>${esc(l.descricao)}</td><td>${esc(l.parte||"—")}</td><td class="muted">${esc(l.categoria||"—")}</td><td class="r num ${pagar?"money-neg":"money-pos"}">${brl(l.valor)}</td><td>${pill(k,t)}</td><td class="r nw">${!l.pago && canWrite ? `<button class="btn sm" data-pagar="${l.id}">${svg("check")} ${pagar?"Marcar pago":"Marcar recebido"}</button> ` : ""}${canWrite?`<button class="btn sm" data-dellanc="${l.id}" aria-label="Excluir">${svg("trash")}</button>`:""}</td></tr>`; }).join("") || '<tr><td colspan="7" class="muted">Nenhum lançamento.</td></tr>'}
  </tbody></table></div></section>`};
}
function modalLanc(tipo){
  const pagar = tipo === "pagar", cats = pagar ? ["Fornecedor","Matéria-prima","Folha de pagamento","Energia","Aluguel","Manutenção","Impostos","Outros"] : ["Venda de pedido","Adiantamento","Outros"];
  $("#modal").innerHTML = `<div class="scrim" data-close="1"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="lc-t"><h3 id="lc-t">${pagar?"Lançar despesa":"Registrar recebimento"}</h3>
    <form id="f-lanc" style="display:grid;gap:12px"><label class="fld"><span>Descrição</span><input id="lc-d" required placeholder="${pagar?"Ex.: Compra de linhas":"Ex.: Pedido #1021"}" autocomplete="off"></label>
      <div class="row"><label class="fld"><span>${pagar?"Fornecedor":"Cliente"}</span><input id="lc-p" list="dl-parte" autocomplete="off"></label><datalist id="dl-parte">${(pagar ? [...new Set(list("lancamentos").filter(l=>l.tipo==="pagar").map(l=>l.parte))] : list("clientes").map(c => c.nome)).filter(Boolean).map(x => `<option value="${esc(x)}">`).join("")}</datalist><label class="fld"><span>Categoria</span><select id="lc-c">${cats.map(c => `<option>${c}</option>`).join("")}</select></label></div>
      <div class="row"><label class="fld"><span>Valor (R$)</span><input id="lc-v" type="number" step="0.01" min="0.01" required></label><label class="fld"><span>Vencimento</span><input id="lc-ven" type="date" value="${dayKey(now())}" required></label><label class="fld" style="flex:0 0 auto;display:flex;gap:6px;align-items:center;padding-bottom:10px"><input type="checkbox" id="lc-pg"> ${pagar?"Já pago":"Já recebido"}</label></div>
      <div class="acts"><button type="button" class="btn" data-close="1">Cancelar</button><button class="btn pri">Salvar</button></div></form></div></div>`;
  $("#f-lanc").addEventListener("submit", e => { e.preventDefault(); const pg = $("#lc-pg").checked;
    put("lancamentos", uid(), {tipo, descricao:$("#lc-d").value.trim(), parte:$("#lc-p").value.trim(), categoria:$("#lc-c").value, valor:+$("#lc-v").value, vencimento:$("#lc-ven").value, pago:pg, pagoEm: pg ? now() : null, criado:now()}); closeModal(); toast("Lançamento salvo."); });
  bindClose();
}
function vConciliacao(){
  const ex = list("extrato").sort((a,b) => b.data.localeCompare(a.data));
  const pend = ex.filter(x => !x.lancId), sug = x => list("lancamentos").filter(l => !l.pago && Math.abs(l.valor - Math.abs(x.valor)) < 0.01 && (x.valor < 0 ? l.tipo === "pagar" : l.tipo === "receber") && Math.abs(diasAte(l.vencimento) - diasAte(x.data)) <= 7);
  const tabs = `<div class="seg" role="group" aria-label="Visão"><button data-ctab="extrato" class="${ui.concTab==="extrato"?"on":""}">Extrato importado</button><button data-ctab="conc" class="${ui.concTab==="conc"?"on":""}">Conciliação</button></div>`;
  let body;
  if (ui.concTab === "conc"){
    body = `<div class="tbl-wrap"><table><thead><tr><th>Data</th><th>Descrição no extrato</th><th class="r">Valor</th><th>Lançamento sugerido</th><th class="r">Ações</th></tr></thead><tbody>${pend.map(x => { const sg = sug(x); return `<tr><td class="num">${dBR(x.data)}</td><td>${esc(x.descricao)}</td><td class="r num ${x.valor<0?"money-neg":"money-pos"}">${x.valor<0?"-":"+"}${brl(Math.abs(x.valor))}</td><td>${sg.length ? `<span class="pick" style="padding-left:6px"><select data-sugsel="${x.id}" aria-label="Lançamento">${sg.map(l => `<option value="${l.id}">${esc(l.descricao)} · venc. ${dBR(l.vencimento)}</option>`).join("")}</select></span>` : '<span class="muted">Nenhum lançamento com esse valor</span>'}</td><td class="r nw">${sg.length && canWrite ? `<button class="btn sm pri" data-conc="${x.id}">${svg("check")} Conciliar</button>` : canWrite ? `<button class="btn sm" data-criarlanc="${x.id}">${svg("plus")} Criar lançamento</button>` : ""}</td></tr>`; }).join("") || '<tr><td colspan="5" class="muted">Tudo conciliado.</td></tr>'}</tbody></table></div>`;
  } else {
    body = `<div class="tbl-wrap"><table><thead><tr><th>Data</th><th>Descrição</th><th class="r">Valor</th><th>Status</th></tr></thead><tbody>${ex.map(x => `<tr><td class="num">${dBR(x.data)}</td><td>${esc(x.descricao)}</td><td class="r num ${x.valor<0?"money-neg":"money-pos"}">${x.valor<0?"-":"+"}${brl(Math.abs(x.valor))}</td><td>${x.lancId ? pill("ok","Conciliado") : pill("warn","Pendente")}</td></tr>`).join("") || '<tr><td colspan="4" class="muted">Nenhum extrato importado. Use “Importar extrato” com o arquivo OFX ou CSV do banco.</td></tr>'}</tbody></table></div>`;
  }
  return {title:"Conciliação Bancária", mtitle:"Financeiro", sub:"Contas a pagar e a receber conferidas com o extrato do banco", right: canWrite ? `<div class="hctl">${pend.some(x => sug(x).length === 1) ? `<button class="btn out" data-act="auto-conc">${svg("check")} Conciliar automaticamente</button>` : ""}<label class="btn pri" style="cursor:pointer">${svg("down")} Importar extrato<input type="file" id="f-extrato" accept=".ofx,.csv,.txt" hidden></label></div>` : "", body:`
  <div class="kpis k4">${kpi("bank","acc","Lançamentos no extrato", `${ex.length}`)}${kpi("checkc","ok","Conciliados", `${ex.length - pend.length}`)}${kpi("alert","warn","Pendentes", `${pend.length}`)}${kpi("wallet","acc","Saldo do período", brl(ex.reduce((a,x) => a + x.valor, 0)))}</div>
  <section class="panel"><div class="row" style="margin-bottom:16px;align-items:center">${tabs}</div>${body}</section>`};
}
function lerExtrato(txt){
  const out = [];
  if (/<STMTTRN>/i.test(txt)){
    txt.split(/<STMTTRN>/i).slice(1).forEach(b => { const g = t => { const m = b.match(new RegExp("<" + t + ">([^<\\r\\n]*)", "i")); return m ? m[1].trim() : ""; };
      const d = g("DTPOSTED"), v = parseFloat(g("TRNAMT").replace(",", ".")); if (d && !isNaN(v)) out.push({data:`${d.slice(0,4)}-${d.slice(4,6)}-${d.slice(6,8)}`, descricao:g("MEMO") || g("NAME") || "Lançamento", valor:v}); });
    return out;
  }
  txt.split(/\r?\n/).forEach(l => { if (!l.trim()) return; const sep = l.includes(";") ? ";" : ","; const c = l.split(sep).map(x => x.replace(/^"|"$/g,"").trim()); if (c.length < 3) return;
    let d = c[0], m; if ((m = d.match(/^(\d{2})\/(\d{2})\/(\d{4})$/))) d = `${m[3]}-${m[2]}-${m[1]}`; if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
    const vs = c[c.length-1].replace(/R\$\s?/,"").replace(/\.(?=\d{3}(\D|$))/g,"").replace(",", "."), v = parseFloat(vs); if (isNaN(v)) return;
    out.push({data:d, descricao:c.slice(1, c.length-1).join(" ") || "Lançamento", valor:v}); });
  return out;
}
async function conciliar(xid, lid){ const x = S.extrato[xid], l = S.lancamentos[lid]; if (!x || !l) return; await patch("extrato", xid, {lancId:lid}); await patch("lancamentos", lid, {pago:true, pagoEm:new Date(x.data + "T12:00:00").getTime()}); }

/* ---------- Relatórios ---------- */
function rangeRel(){
  const d = new Date(); d.setHours(0,0,0,0); const am = d.getTime()+DAY;
  if (ui.relPer === "hoje") return [d.getTime(), am];
  if (ui.relPer === "semana") return [d.getTime()-((d.getDay()+6)%7)*DAY, am];
  if (ui.relPer === "30") return [d.getTime()-29*DAY, am];
  if (ui.relPer === "mespassado") return [new Date(d.getFullYear(), d.getMonth()-1, 1).getTime(), new Date(d.getFullYear(), d.getMonth(), 1).getTime()];
  return [new Date(d.getFullYear(), d.getMonth(), 1).getTime(), am];
}
const perLabel = () => { const [a,b] = rangeRel(); return dBRy(dayKey(a)) + " – " + dBRy(dayKey(b-1)); };
// filtros do relatório por funcionária: etapa (nome) e pedido/lote
const etKey = a => a.etapa.trim().toLowerCase();
const relFiltro = a => (!ui.relEt || etKey(a) === ui.relEt) && (!ui.relPed || a.pedidoId === ui.relPed);
function relAtvs(ini, fim){ return atvList().filter(a => a.costureira && a.inicio && a.inicio < fim && (a.fim||now()) >= ini && relFiltro(a)); }
// produção agrupada por etapa (respeita os filtros e a funcionária escolhida)
function relPorEtapa(ini, fim){
  const g = {}, ger = {}; mediasEtapa(ini, fim).forEach(o => ger[o.k] = o.med);
  relAtvs(ini, fim).filter(a => !ui.relCost || a.costureira === ui.relCost).forEach(a => { if (a.status !== "concluida" || !a.fim || a.fim < ini || a.fim >= fim) return;
    const tp = tipoSac(a.sac), k = tp + "|" + etKey(a), o = g[k] = g[k] || {k, tipo:tp, etapa:a.etapa.trim(), n:0, prod:0, ordem:0, cs:new Set()};
    o.n++; o.prod += prodMs(a); o.ordem += a.ordem || 0; o.cs.add(a.costureira); });
  return Object.values(g).map(o => Object.assign(o, {med: o.n ? o.prod / o.n : 0, geral: ger[o.k] || 0, ordem:o.ordem / o.n, nCost:o.cs.size})).sort((a,b) => TIPOS.indexOf(a.tipo) - TIPOS.indexOf(b.tipo) || a.ordem - b.ordem);
}
/* Tempo de cada etapa, de todas as costureiras: atividades (etapas de um pacote) concluídas no período.
   Base do relatório por funcionária e do painel do Início. Não conta peças: cada etapa concluída é 1 atividade. */
function mediasEtapa(ini, fim){
  const g = {};
  atvList().forEach(a => { if (a.status !== "concluida" || !a.fim || a.fim < ini || a.fim >= fim || a.externa) return; const ms = prodMs(a); if (!ms) return;
    const tp = tipoSac(a.sac), k = tp + "|" + etKey(a), o = g[k] = g[k] || {k, tipo:tp, etapa:a.etapa.trim(), n:0, ms:0, ordem:0, cs:new Set(), min:Infinity, max:0};
    o.n++; o.ms += ms; o.ordem += a.ordem || 0; o.cs.add(a.costureira); o.min = Math.min(o.min, ms); o.max = Math.max(o.max, ms); });
  return Object.values(g).map(o => Object.assign(o, {med:o.ms / o.n, ordem:o.ordem / o.n, nCost:[...o.cs].filter(Boolean).length}))
    .sort((a,b) => TIPOS.indexOf(a.tipo) - TIPOS.indexOf(b.tipo) || a.ordem - b.ordem);
}
const relFiltroTxt = () => [ui.relCost ? cName(ui.relCost) : "", ui.relEt ? "Etapa: " + ((atvList().find(a => etKey(a) === ui.relEt) || {}).etapa || ui.relEt) : "", ui.relPed && S.pedidos[ui.relPed] ? "Pedido #" + S.pedidos[ui.relPed].numero : ""].filter(Boolean).join(" · ");
// por funcionária: etapas concluídas, tempo trabalhado, tempo médio por etapa e comparação com a média geral das mesmas etapas
function relF(){
  const [ini, fim] = rangeRel(), por = {}, ger = {}; mediasEtapa(ini, fim).forEach(o => ger[o.k] = o.med);
  relAtvs(ini, fim).forEach(a => {
    const o = por[a.costureira] || (por[a.costureira] = {n:0, prod:0, msConc:0, pausa:0, rel:0, nRel:0, lista:[]});
    o.prod += prodMs(a); o.pausa += pausaTot(a); o.lista.push(a);
    if (a.status === "concluida" && a.fim >= ini && a.fim < fim){ const ms = prodMs(a); o.n++; o.msConc += ms; const gm = ger[tipoSac(a.sac) + "|" + etKey(a)]; if (gm && ms){ o.rel += ms / gm; o.nRel++; } }
  });
  return {ini, fim, rows: Object.entries(por).map(([c,o]) => Object.assign({c, nome:cName(c), media: o.n ? o.msConc / 60000 / o.n : 0, comp: o.nRel ? o.rel / o.nRel : null}, o)).sort((a,b) => b.n - a.n || b.prod - a.prod)};
}
// 0,85 = 15% mais rápida que a média geral das mesmas etapas
const compPill = v => v == null ? '<span class="muted">—</span>' : Math.abs(v - 1) < .05 ? pill("idle", "na média") : v < 1 ? pill("ok", `${Math.round((1 - v) * 100)}% mais rápida`) : pill("warn", `${Math.round((v - 1) * 100)}% mais lenta`);
const compTxt = v => v == null ? "" : Math.abs(v - 1) < .05 ? "na média" : v < 1 ? `${Math.round((1 - v) * 100)}% mais rápida` : `${Math.round((v - 1) * 100)}% mais lenta`;
const minTxt = ms => ms ? (ms < 3600000 ? Math.round(ms / 60000) + " min" : hmin(ms)) : "—";
// tempo médio por etapa: atividades concluídas (no período, ou todas) agrupadas por tipo de peça + etapa
const tipoSac = s => s.tipo || pedOf(s).tipo || tipoDe(pedOf(s).produto);
function relEtapas(ini, fim){
  const g = {};
  atvList().forEach(a => { if (a.status !== "concluida" || !a.fim || (ini != null && (a.fim < ini || a.fim >= fim))) return;
    const ms = prodMs(a), pc = a.feitas || a.pecas || 0; if (!ms || !pc) return;
    const tp = tipoSac(a.sac), k = tp + "|" + a.etapa.trim().toLowerCase(), o = g[k] = g[k] || {tipo:tp, etapa:a.etapa.trim(), n:0, pecas:0, ms:0, ordem:0, cs:new Set(), final:false};
    o.n++; o.pecas += pc; o.ms += ms; o.ordem += a.ordem || 0; o.cs.add(a.costureira); o.final = o.final || !!a.final; });
  return Object.values(g).map(o => Object.assign(o, {ordem:o.ordem / o.n, minPeca:o.ms / 60000 / o.pecas, nCost:[...o.cs].filter(Boolean).length}))
    .sort((a,b) => TIPOS.indexOf(a.tipo) - TIPOS.indexOf(b.tipo) || a.ordem - b.ordem);
}
// previsão de costura de uma peça a partir do histórico real (min por peça de cada etapa × quantidade)
function previsaoPeca(tipo, etapas, qtd){
  const base = {}; relEtapas().forEach(o => { if (o.tipo === tipo) base[o.etapa.toLowerCase()] = o.minPeca; });
  let min = 0, conhecidas = 0; etapas.forEach(e => { const m = base[e.nome.trim().toLowerCase()]; if (m != null){ min += m * qtd; conhecidas++; } });
  return {min, conhecidas, total:etapas.length};
}
const txtPrev = (pv, qtd) => !qtd || !pv.conhecidas ? "" : `Tempo estimado de costura: ${hmin(pv.min * 60000)} (${dec(pv.min / qtd)} min por peça, somando as etapas)${pv.conhecidas < pv.total ? ` · ${pv.total - pv.conhecidas} ${plural(pv.total - pv.conhecidas,"etapa ainda sem","etapas ainda sem")} histórico` : ""}.`;
// entregas: pedidos concluídos no período e se saíram até a data combinada
function entregas(ini, fim){
  const hj = dayKey(now()), em7 = dayKey(now() + 7*DAY); let entregues = 0, noPrazo = 0, diasAtr = 0, abertosAtras = 0, prox = 0;
  list("pedidos").forEach(p => { if (pedConcluido(p.id)){ const f = pedFim(p.id); if (f >= ini && f < fim){ entregues++; const d = Math.round((new Date(dayKey(f) + "T12:00:00") - new Date(p.entrega + "T12:00:00")) / DAY); if (d <= 0) noPrazo++; else diasAtr += d; } }
    else if (sacsDoPedido(p.id).length){ if (p.entrega < hj) abertosAtras++; else if (p.entrega <= em7) prox++; } });
  const atrasados = entregues - noPrazo; return {entregues, noPrazo, atrasados, pct: entregues ? noPrazo / entregues * 100 : 0, mediaAtraso: atrasados ? diasAtr / atrasados : 0, abertosAtras, prox};
}
function relP(){
  const [ini, fim] = rangeRel();
  return list("pedidos").filter(p => sacsDoPedido(p.id).some(s => s.inicio && s.inicio < fim && (s.fim||now()) >= ini)).map(p => { const ss = sacsDoPedido(p.id), prod = ss.reduce((a,s) => a + prodMs(s), 0);
    return Object.assign({}, p, {sacs:ss.length, conc:ss.filter(s => s.status==="concluida").length, prod, pausa:ss.reduce((a,s) => a + pausaTot(s), 0), minPeca: p.pecas ? prod/60000/p.pecas : 0, prog:Math.round(pedProg(p.id)*100), sit:pedSit(p), cliente:cliName(p.clienteId)}); }).sort((a,b) => cmpNum(b.numero, a.numero));
}
function vRel(){
  const r = route(); ui.relTab = r === "rel-gerencial" ? "ped" : r === "rel-ocorrencias" ? "oc" : "func";
  const perSel = `<span class="pick">${svg("cal")}<select id="f-relper" aria-label="Período">${[["hoje","Hoje"],["semana","Esta semana"],["mes", perLabel()],["mespassado","Mês passado"],["30","Últimos 30 dias"]].map(([k,l]) => `<option value="${k}" ${ui.relPer===k?"selected":""}>${k==="mes"?(ui.relPer==="mes"?l:"Este mês"):l}</option>`).join("")}</select></span>`;
  const expBtns = `<button class="btn out" data-act="pdf">${svg("file")} PDF</button><button class="btn pri" data-act="xls">${svg("down")} Exportar</button>`;
  if (ui.relTab === "ped"){
    const rows = relP();
    const [ri, rf] = rangeRel(), ets = relEtapas(ri, rf), en = entregas(ri, rf);
    const kEnt = `<div class="kpis k4" style="margin-bottom:16px">${kpi("checkc","ok","Entregues no período", fmtN(en.entregues), `${en.noPrazo} no prazo · ${en.atrasados} com atraso`)}${kpi("trend", en.pct >= 90 ? "ok" : en.pct >= 70 ? "warn" : "bad", "Entregas no prazo", en.entregues ? Math.round(en.pct) + "%" : "—", en.entregues ? (en.mediaAtraso ? `atraso médio ${dec(en.mediaAtraso)} dias` : "nenhum atraso") : "nenhuma entrega no período")}${kpi("alert","bad","Atrasados em aberto", fmtN(en.abertosAtras), en.abertosAtras ? "precisam de atenção" : "nenhum")}${kpi("cal","warn","Entregas nos próximos 7 dias", fmtN(en.prox), "pedidos em aberto")}</div>`;
    const etPanel = `<section class="panel" style="margin-top:16px"><div class="ph2" style="margin-bottom:4px">Tempo médio por etapa</div><p class="muted" style="margin:0 0 12px;font-size:12.5px">Atividades concluídas no período. Base real para planejar prazos e formar preços.</p>
      <div class="tbl-wrap"><table><thead><tr><th>Tipo</th><th>Etapa</th><th class="r">Atividades</th><th class="r">Peças</th><th class="r">Min por peça</th><th class="r">Pacote de ${S.config.pecasPacote||8}</th><th class="r">Costureiras</th></tr></thead><tbody>
      ${ets.map((o, i) => `<tr${i && ets[i-1].tipo !== o.tipo ? ' class="sep"' : ""}><td>${i && ets[i-1].tipo === o.tipo ? "" : pill("acc", TIPO_NOME[o.tipo] || o.tipo)}</td><td><b style="font-weight:600">${esc(o.etapa)}</b></td><td class="r num">${o.n}</td><td class="r num">${fmtN(o.pecas)}</td><td class="r num"><b>${dec(o.minPeca)}</b></td><td class="r num">${hmin(o.minPeca * (S.config.pecasPacote||8) * 60000)}</td><td class="r num">${o.nCost}</td></tr>`).join("") || '<tr><td colspan="7" class="muted">Nenhuma atividade concluída no período.</td></tr>'}</tbody></table></div></section>`;
    return {title:"Relatórios Gerenciais", mtitle:"Relatórios", sub:"Entregas no prazo, pedidos e tempo médio por etapa", body:`${kEnt}<section class="panel"><div class="row" style="margin-bottom:16px;align-items:center">${perSel}<div class="hctl" style="margin-left:auto">${expBtns}</div></div><div class="tbl-wrap"><table><thead><tr><th>Pedido</th><th>Cliente</th><th>Produto</th><th class="r">Peças</th><th class="r">Sacolas</th><th class="r">Tempo total</th><th class="r">Min/peça</th><th>Andamento</th><th>Entrega</th><th>Situação</th></tr></thead><tbody>
      ${rows.map(p => `<tr class="click" data-ped="${p.id}"><td class="num"><b>#${p.numero}</b></td><td class="nw">${esc(p.cliente)}</td><td class="nw">${esc(prodCurto(p))}</td><td class="r num">${p.pecas}</td><td class="r num">${p.conc}/${p.sacs}</td><td class="r num">${hmin(p.prod)}</td><td class="r num">${dec(p.minPeca)}</td><td><div class="prog"><div class="bar"><i style="width:${p.prog}%"></i></div><span class="num">${p.prog}%</span></div></td><td class="num">${dBR(p.entrega)}</td><td>${pill(p.sit[0],p.sit[1],p.sit[2])}</td></tr>`).join("") || '<tr><td colspan="10" class="muted">Nenhum pedido com produção no período.</td></tr>'}</tbody></table></div></section>${etPanel}`};
  }
  if (ui.relTab === "oc"){
    const [ini, fim] = rangeRel(), noPer = list("ocorrencias").filter(o => o.data >= ini && o.data < fim), oc = noPer.filter(o => (!ui.ocCost || o.costureira === ui.ocCost) && (!ui.ocTipo || o.tipo === ui.ocTipo)).sort((a,b) => b.data - a.data);
    const ocTipos = [...new Set(noPer.map(o => o.tipo).concat(ui.ocTipo ? [ui.ocTipo] : []))].sort(), ocH = oc.reduce((a, o) => a + (+o.horas || 0), 0);
    const ocFil = `<span class="pick" style="padding-left:6px"><select id="f-occ" aria-label="Costureira"><option value="">Todas as costureiras</option>${costList().map(c => `<option value="${c.id}" ${ui.ocCost===c.id?"selected":""}>${esc(c.nome)}</option>`).join("")}</select></span>
      <span class="pick" style="padding-left:6px"><select id="f-oct" aria-label="Tipo"><option value="">Todos os tipos</option>${ocTipos.map(t => `<option ${ui.ocTipo===t?"selected":""}>${esc(t)}</option>`).join("")}</select></span>
      ${ui.ocCost || ui.ocTipo ? `<button class="btn sm" data-oclimpa="1">Limpar filtros</button>` : ""}<span class="muted" style="margin-left:auto;font-size:12.5px">${oc.length} ${plural(oc.length, "ocorrência", "ocorrências")}${ocH ? ` · ${dec(ocH)} h` : ""}</span>`;
    return {title:"Ocorrências", mtitle:"Ocorrências", sub:"Faltas, horas extras, atrasos e avisos das costureiras", right: canWrite?`<button class="btn pri" data-act="nova-oc">${svg("plus")} Registrar ocorrência</button>`:"", body:`<section class="panel"><div class="row" style="margin-bottom:16px;align-items:center">${perSel}${ocFil}</div><div class="tbl-wrap"><table><thead><tr><th>Data</th><th>Costureira</th><th>Tipo</th><th class="r">Horas</th><th>Observação</th><th>Registrado por</th><th></th></tr></thead><tbody>
      ${oc.map(o => `<tr><td class="num">${dBR(dayKey(o.data))}</td><td><span style="display:inline-flex;gap:8px;align-items:center">${avatar(o.costureira,24)}${esc(cName(o.costureira))}</span></td><td>${pill(o.tipo==="Falta"?"bad":o.tipo==="Hora extra"?"acc":o.tipo==="Atraso"?"warn":"idle", o.tipo)}</td><td class="r num">${o.horas?dec(o.horas):"—"}</td><td class="muted">${esc(o.obs||"")}</td><td class="muted">${o.origem==="costureira" ? (o.resolvidaEm ? "App · resolvido" : "App da produção") : "Gestão"}</td><td class="r nw">${canWrite && o.origem==="costureira" && !o.resolvidaEm ? `<button class="btn sm pri" data-resoc="${o.id}">${svg("check")} Resolvido</button> ` : ""}${canWrite?`<button class="btn sm" data-edoc="${o.id}" aria-label="Editar">${svg("edit")}</button> <button class="btn sm" data-deloc="${o.id}" aria-label="Excluir">${svg("trash")}</button>`:""}</td></tr>`).join("") || `<tr><td colspan="7" class="muted">Nenhuma ocorrência ${ui.ocCost || ui.ocTipo ? "com esses filtros " : ""}no período.</td></tr>`}</tbody></table></div></section>`};
  }
  const {rows, ini:rI, fim:rF} = relF(), vis = ui.relCost ? rows.filter(x => x.c === ui.relCost) : rows, tot = vis.reduce((a,x) => ({n:a.n + x.n, h:a.h + x.prod, c:a.c + x.msConc}), {n:0, h:0, c:0});
  const noPer = atvList().filter(a => a.costureira && a.inicio && a.inicio < rF && (a.fim||now()) >= rI);
  const etOpts = [...new Map(noPer.map(a => [etKey(a), a.etapa.trim()])).entries()].sort((a,b) => a[1].localeCompare(b[1]));
  const pedOpts = [...new Set(noPer.map(a => a.pedidoId))].filter(id => S.pedidos[id]).map(id => Object.assign({id}, S.pedidos[id])).sort((a,b) => cmpNum(b.numero, a.numero));
  const pe = relPorEtapa(rI, rF), filtrado = ui.relEt || ui.relPed;
  return {title:"Relatório de Produção por Funcionária", mtitle:"Relatórios", sub:"Etapas concluídas e tempos de cada funcionária · exportação em PDF e Excel", body:`
  <div class="g-main" style="grid-template-columns:minmax(0,3fr) minmax(220px,1fr)">
    <section class="panel"><div class="row" style="margin-bottom:16px;align-items:center">${perSel}<span class="pick" style="padding-left:6px"><select id="f-relcost" aria-label="Funcionária"><option value="">Todas as costureiras</option>${costList().map(c => `<option value="${c.id}" ${ui.relCost===c.id?"selected":""}>${esc(c.nome)}</option>`).join("")}</select></span>
      <span class="pick" style="padding-left:6px"><select id="f-relet" aria-label="Etapa"><option value="">Todas as etapas</option>${etOpts.map(([k,n]) => `<option value="${esc(k)}" ${ui.relEt===k?"selected":""}>${esc(n)}</option>`).join("")}</select></span>
      <span class="pick" style="padding-left:6px"><select id="f-relped" aria-label="Pedido ou lote"><option value="">Todos os pedidos</option>${pedOpts.map(p => `<option value="${p.id}" ${ui.relPed===p.id?"selected":""}>#${p.numero} · ${esc(prodCurto(p))}</option>`).join("")}</select></span>
      ${filtrado ? `<button class="btn sm" data-act="rel-limpar">Limpar filtros</button>` : ""}<div class="hctl" style="margin-left:auto">${expBtns}</div></div>
      <div class="tbl-wrap"><table><thead><tr><th>Funcionária</th><th class="r">Etapas concluídas</th><th class="r">Tempo trabalhado</th><th class="r">Tempo médio por etapa</th><th>Comparado à média geral</th></tr></thead><tbody>
      ${vis.map(x => `<tr><td><span style="display:inline-flex;gap:9px;align-items:center">${avatar(x.c,26)}<b style="font-weight:500">${esc(x.nome)}</b></span></td><td class="r num">${x.n}</td><td class="r num">${hmin(x.prod)}</td><td class="r num">${x.n ? minTxt(x.msConc / x.n) : "—"}</td><td>${compPill(x.comp)}</td></tr>`).join("") || '<tr><td colspan="5" class="muted">Nenhuma produção no período.</td></tr>'}</tbody></table></div>
      <p class="muted" style="margin:8px 0 0;font-size:12px">Cada etapa de um pacote concluída conta como 1 etapa para quem fez. O tempo já desconta as pausas. A comparação olha as mesmas etapas que ela fez contra a média de todas as costureiras no período.</p>
      <div class="ph2" style="margin:20px 0 8px">Tempo por etapa${ui.relCost ? " · " + esc(cName(ui.relCost)) : ""}</div>
      <div class="tbl-wrap"><table><thead><tr><th>Tipo</th><th>Etapa</th><th class="r">Concluídas</th><th class="r">Tempo total</th><th class="r">Tempo médio${ui.relCost ? " dela" : ""}</th>${ui.relCost ? `<th class="r">Média geral</th>` : ""}<th class="r">Costureiras</th></tr></thead><tbody>
      ${pe.map((o, i) => `<tr${i && pe[i-1].tipo !== o.tipo ? ' class="sep"' : ""}><td>${i && pe[i-1].tipo === o.tipo ? "" : pill("acc", TIPO_NOME[o.tipo] || o.tipo)}</td><td><b style="font-weight:600">${esc(o.etapa)}</b></td><td class="r num">${o.n}</td><td class="r num">${hmin(o.prod)}</td><td class="r num"><b>${minTxt(o.med)}</b></td>${ui.relCost ? `<td class="r num">${minTxt(o.geral)}</td>` : ""}<td class="r num">${o.nCost}</td></tr>`).join("") || `<tr><td colspan="${ui.relCost ? 7 : 6}" class="muted">Nenhuma etapa concluída no período.</td></tr>`}</tbody></table></div></section>
    <section class="panel"><div class="ph2" style="font-size:14px">Total Geral</div><div class="stack" style="gap:16px">${[["Etapas concluídas",fmtN(tot.n),""],["Tempo trabalhado",hmin(tot.h),""],["Tempo médio por etapa",tot.n ? minTxt(tot.c / tot.n) : "—",""]].map(([l,v,u]) => `<div><span class="muted" style="font-size:12px">${l}</span><div class="num" style="font-size:26px;font-weight:700;line-height:1.15">${v} <span style="font-size:13px;font-weight:500;color:var(--fg-3)">${u}</span></div></div>`).join("")}</div></section>
  </div>`};
}
/* ---------- Pagamento das costureiras por produção: peças de cada etapa × valor por peça da etapa ---------- */
const vetKey = (tipo, etapa) => tipo + "|" + String(etapa).trim().toLowerCase();
const valorEt = (tipo, etapa) => { const v = (S.config.valorEtapa || {})[vetKey(tipo, etapa)]; return v == null || v === "" ? null : +v; };
function pagamento(ini, fim){
  const por = {};
  atvList().forEach(a => (a.hist || []).forEach(h => { if (h.tipo !== "pecas" || h.t < ini || h.t >= fim || !h.n) return;
    const c = h.c || a.costureira; if (!c) return; const tp = tipoSac(a.sac), k = vetKey(tp, a.etapa), o = por[c] = por[c] || {c, nome:cName(c), linhas:{}, pecas:0, total:0, semValor:0};
    const l = o.linhas[k] = o.linhas[k] || {tipo:tp, etapa:a.etapa.trim(), pecas:0}; l.pecas += h.n; o.pecas += h.n; }));
  Object.values(por).forEach(o => { o.linhas = Object.values(o.linhas).map(l => { const v = valorEt(l.tipo, l.etapa); return Object.assign(l, {valor:v, total:v == null ? 0 : l.pecas * v}); })
    .sort((a,b) => TIPOS.indexOf(a.tipo) - TIPOS.indexOf(b.tipo) || b.pecas - a.pecas);
    o.total = o.linhas.reduce((x, l) => x + l.total, 0); o.semValor = o.linhas.filter(l => l.valor == null).reduce((x, l) => x + l.pecas, 0); });
  return Object.values(por).sort((a,b) => b.total - a.total || b.pecas - a.pecas);
}
function vPagamento(){
  const [ini, fim] = rangeRel(), rows = pagamento(ini, fim), tot = rows.reduce((a, r) => ({p:a.p + r.pecas, t:a.t + r.total, s:a.s + r.semValor}), {p:0, t:0, s:0}), dis = canWrite ? "" : "disabled";
  const perSel = `<span class="pick">${svg("cal")}<select id="f-relper" aria-label="Período">${[["semana","Esta semana"],["mes","Este mês"],["mespassado","Mês passado"],["30","Últimos 30 dias"],["hoje","Hoje"]].map(([k,l]) => `<option value="${k}" ${(ui.relPer||"mes")===k?"selected":""}>${l}</option>`).join("")}</select></span>`;
  // etapas que aparecem na tabela de valores: as padrão de cada tipo + as usadas no período
  const ets = []; const vistos = new Set(); const add = (t, n) => { const k = vetKey(t, n); if (!vistos.has(k)){ vistos.add(k); ets.push([t, n.trim()]); } };
  TIPOS.forEach(t => etapasDoTipo(t).forEach(e => add(t, e.nome))); rows.forEach(r => r.linhas.forEach(l => add(l.tipo, l.etapa)));
  const ab = ui.pagAberta;
  return {title:"Pagamento das costureiras", mtitle:"Pagamento", sub:"Quanto cada costureira produziu no período, em peças e em reais", right:`<div class="hctl">${perSel}<button class="btn out" data-pgexp="pdf">${svg("file")} PDF</button><button class="btn pri" data-pgexp="xls">${svg("down")} Excel</button></div>`, body:`
    <div class="kpis k4" style="margin-bottom:16px">${kpi("users","acc","Costureiras com produção", fmtN(rows.length), perLabel())}${kpi("shirt","acc","Peças no período", fmtN(tot.p), "somando todas as etapas")}${kpi("wallet","ok","Total a pagar", brl(tot.t), "pelos valores por etapa")}${kpi("alert", tot.s ? "warn" : "ok", "Peças sem valor", fmtN(tot.s), tot.s ? "preencha o valor da etapa abaixo" : "todas as etapas têm valor")}</div>
    <div class="g-main" style="grid-template-columns:minmax(0,3fr) minmax(280px,2fr)">
    <section class="panel"><div class="ph2" style="margin-bottom:10px">Por costureira</div>
      <div class="tbl-wrap"><table><thead><tr><th>Costureira</th><th class="r">Peças</th><th class="r">Total</th><th></th></tr></thead><tbody>
      ${rows.map(r => `<tr class="click" data-pgab="${r.c}"><td><span style="display:inline-flex;gap:9px;align-items:center">${avatar(r.c,26)}<b style="font-weight:600">${esc(r.nome)}</b></span>${r.semValor ? ` <span class="pill warn">${r.semValor} sem valor</span>` : ""}</td><td class="r num">${fmtN(r.pecas)}</td><td class="r num"><b>${brl(r.total)}</b></td><td class="r nw"><button class="btn sm" data-pgpdf="${r.c}">${svg("file")} Recibo</button></td></tr>
        ${ab === r.c ? `<tr><td colspan="4" style="background:var(--surface-2)"><table class="sub"><tbody>${r.linhas.map(l => `<tr><td>${pill("acc", TIPO_NOME[l.tipo] || l.tipo)} ${esc(l.etapa)}</td><td class="r num">${fmtN(l.pecas)} pç</td><td class="r num">${l.valor == null ? '<span class="muted">sem valor</span>' : brl(l.valor)}</td><td class="r num"><b>${brl(l.total)}</b></td></tr>`).join("")}</tbody></table></td></tr>` : ""}`).join("")
        || '<tr><td colspan="4" class="muted">Nenhuma peça registrada no período.</td></tr>'}</tbody>${rows.length ? `<tfoot><tr><td><b>Total</b></td><td class="r num"><b>${fmtN(tot.p)}</b></td><td class="r num"><b>${brl(tot.t)}</b></td><td></td></tr></tfoot>` : ""}</table></div>
      <p class="muted" style="font-size:12px;margin:10px 0 0">Toque numa costureira para ver as peças por etapa. Conta as peças marcadas no app dentro do período.</p></section>
    <section class="panel"><div class="ph2" style="margin-bottom:4px">Valor por peça de cada etapa</div><p class="muted" style="margin:0 0 10px;font-size:12.5px">Quanto a costureira recebe por peça em cada etapa. Deixe vazio se a etapa não é paga por produção.</p>
      <form id="f-vet"><div class="tbl-wrap" style="max-height:520px;overflow:auto"><table><thead><tr><th>Tipo</th><th>Etapa</th><th class="r">R$ por peça</th></tr></thead><tbody>
      ${ets.map(([t, n], i) => `<tr${i && ets[i-1][0] !== t ? ' class="sep"' : ""}><td>${i && ets[i-1][0] === t ? "" : pill("acc", TIPO_NOME[t] || t)}</td><td>${esc(n)}</td><td class="r"><input class="preco-in num" type="number" min="0" step="0.01" data-vet="${esc(vetKey(t, n))}" value="${valorEt(t, n) ?? ""}" placeholder="0,00" ${dis}></td></tr>`).join("")}</tbody></table></div>
      ${canWrite ? `<div style="margin-top:12px"><button class="btn pri">Salvar valores</button></div>` : ""}</form></section></div>`};
}
function pagExport(tipo, cid){
  const [ini, fim] = rangeRel(), rows = pagamento(ini, fim), per = perLabel(), tag = dayKey(now());
  if (tipo === "pdf" && cid){ const r = rows.find(x => x.c === cid); if (!r) return toast("Sem produção no período.");
    return pdf("recibo-" + r.nome.split(" ")[0].toLowerCase() + "-" + tag, "Pagamento por produção · " + r.nome, empNome() + " · Período: " + per, ["Etapa","Tipo","Peças","R$ por peça","Total"],
      r.linhas.map(l => [l.etapa, TIPO_NOME[l.tipo] || l.tipo, fmtN(l.pecas), l.valor == null ? "sem valor" : brl(l.valor), brl(l.total)]).concat([["", "", "", "", ""], ["Assinatura da costureira: ____________________________", "", "", "", ""]]),
      [["Peças", fmtN(r.pecas)],["Total a receber", brl(r.total)],["Peças sem valor", fmtN(r.semValor)],["Período", per]]); }
  if (tipo === "pdf") return pdf("pagamento-costureiras-" + tag, "Pagamento das costureiras", empNome() + " · Período: " + per, ["Costureira","Peças","Peças sem valor","Total"], rows.map(r => [r.nome, fmtN(r.pecas), fmtN(r.semValor), brl(r.total)]),
    [["Costureiras", rows.length],["Peças", fmtN(rows.reduce((a,r) => a + r.pecas, 0))],["Total", brl(rows.reduce((a,r) => a + r.total, 0))]]);
  const det = [["Costureira","Tipo","Etapa","Peças","R$ por peça","Total"]]; rows.forEach(r => r.linhas.forEach(l => det.push([r.nome, TIPO_NOME[l.tipo] || l.tipo, l.etapa, l.pecas, l.valor == null ? "" : l.valor, +l.total.toFixed(2)])));
  return xlsx("pagamento-costureiras-" + tag, [["Resumo", [["Pagamento das costureiras — " + per], [], ["Costureira","Peças","Peças sem valor","Total (R$)"], ...rows.map(r => [r.nome, r.pecas, r.semValor, +r.total.toFixed(2)])], [26,10,14,14]], ["Por etapa", det, [26,12,28,10,12,12]]]);
}
function bindPagamento(){
  $$("[data-pgab]").forEach(tr => tr.addEventListener("click", e => { if (e.target.closest("button")) return; ui.pagAberta = ui.pagAberta === tr.dataset.pgab ? null : tr.dataset.pgab; render(); }));
  $$("[data-pgpdf]").forEach(b => b.addEventListener("click", e => { e.stopPropagation(); pagExport("pdf", b.dataset.pgpdf); }));
  $$("[data-pgexp]").forEach(b => b.addEventListener("click", () => pagExport(b.dataset.pgexp)));
  const f = $("#f-vet"); if (f) f.addEventListener("submit", e => { e.preventDefault(); const v = Object.assign({}, S.config.valorEtapa || {});
    $$("[data-vet]").forEach(i => { if (i.value === "") delete v[i.dataset.vet]; else v[i.dataset.vet] = Math.max(0, +i.value); });
    put("config", "geral", Object.assign({}, S.config, {valorEtapa:v})); toast("Valores salvos."); });
}
function vHistorico(){
  const its = AUD.itens || [], q = (ui.audQ || "").trim().toLowerCase(), quem = [...new Set(its.map(x => x.u))];
  const vis = its.filter(x => (!ui.audU || x.u === ui.audU) && (!ui.audA || x.acao === ui.audA) && (!q || (x.txt + " " + x.det).toLowerCase().includes(q)));
  const AC = {criou:["ok","Criou"], alterou:["acc","Alterou"], apagou:["bad","Apagou"], sistema:["warn","Sistema"]}, lim = ui.audLim || 100;
  return {title:"Histórico de alterações", mtitle:"Histórico", sub:"Quem mudou o quê na gestão, e quando · as ações das costureiras ficam no registro de cada pacote", body:`<section class="panel">
    <div class="row" style="margin-bottom:14px;align-items:center"><div class="search" style="flex:0 1 300px">${svg("search")}<input id="f-audq" type="search" placeholder="Buscar pedido, cliente, campo..." value="${esc(ui.audQ || "")}"></div>
      <span class="pick" style="padding-left:6px"><select id="f-audu" aria-label="Quem"><option value="">Todas as pessoas</option>${quem.map(u => `<option ${ui.audU===u?"selected":""}>${esc(u)}</option>`).join("")}</select></span>
      <span class="pick" style="padding-left:6px"><select id="f-auda" aria-label="Ação"><option value="">Todas as ações</option>${Object.entries(AC).map(([k,[,l]]) => `<option value="${k}" ${ui.audA===k?"selected":""}>${l}</option>`).join("")}</select></span>
      <span class="muted" style="margin-left:auto;font-size:12.5px">${vis.length} ${plural(vis.length,"registro","registros")} · guarda os últimos 800</span></div>
    <div class="tbl-wrap"><table><thead><tr><th>Quando</th><th>Quem</th><th>Ação</th><th>O quê</th><th>Detalhe</th></tr></thead><tbody>
    ${vis.slice(0, lim).map(x => `<tr><td class="num nw">${dBR(dayKey(x.t))} ${hm(x.t)}</td><td class="nw">${esc(x.u)}</td><td>${pill(...(AC[x.acao] || ["idle", x.acao]))}</td><td>${x.col === "pedidos" && S.pedidos[x.id] ? `<a href="#" data-ped="${x.id}"><b>${esc(x.txt)}</b></a>` : `<b style="font-weight:600">${esc(x.txt)}</b>`}</td><td class="muted" style="font-size:12.5px">${esc(x.det)}</td></tr>`).join("")
      || '<tr><td colspan="5" class="muted">Nenhuma alteração registrada ainda. A partir de agora, cada mudança feita na gestão aparece aqui.</td></tr>'}</tbody></table></div>
    ${vis.length > lim ? `<div style="margin-top:12px"><button class="btn sm" data-audmais>Mostrar mais</button></div>` : ""}</section>`};
}
/* ---------- Tipos e produtos: tipo de pedido → etapas → produtos → grade da sacola (quantidade de cada pacote) ---------- */
const somaGrade = g => g.reduce((a, b) => a + b, 0);
const gradeDe = m => Array.isArray(m && m.grade) ? m.grade.map(x => x | 0).filter(x => x > 0) : [];
const modeloPorLabel = v => { v = String(v || "").trim().toLowerCase(); return modelosCfg().find(m => modeloLabel(m).toLowerCase() === v || m.nome.toLowerCase() === v || (m.ref && m.ref.toLowerCase() === v)) || null; };
// de onde vem a divisão dos pacotes: grade do produto → grade do tipo de pedido → padrão das Configurações
function gradeEfetiva(tipoId, m){
  const gp = gradeDe(m); if (gp.length) return {grade:gp, origem:`a grade do produto ${modeloLabel(m)}`, onde:"Tipos e produtos"};
  const gt = gradeDe(tipoPorId(tipoId)); if (gt.length) return {grade:gt, origem:`a grade do tipo ${TIPO_NOME[tipoId] || tipoId}`, onde:"Tipos e produtos"};
  return {grade:null, origem:`o padrão (sacolas de ${S.config.pecasSacola || 49} peças em pacotes de ${S.config.pecasPacote || 8})`, onde:"Tipos e produtos (ou o padrão em Configurações)"};
}
const planoGrade = (qtd, g) => g.grade ? planoDivisao(qtd, somaGrade(g.grade), {modo:"lista", lista:g.grade}) : planoDivisao(qtd, S.config.pecasSacola || 49, DIV_PADRAO());

async function salvarTipos(tipos, extra){ await put("config", "geral", Object.assign({}, S.config, {tipos}, extra || {})); }
const tiposCopia = () => JSON.parse(JSON.stringify(tiposCfg()));
async function salvarModelos(fn){ await put("config", "geral", Object.assign({}, S.config, {tipos:S.config.tipos && S.config.tipos.length ? S.config.tipos : tiposCopia(), modelos:fn(JSON.parse(JSON.stringify(modelosCfg())))})); }
function vProdutos(){
  const ts = tiposCfg(); if (!ui.tipoSel || !tipoPorId(ui.tipoSel)) ui.tipoSel = (ts[0] || {}).id;
  const t = tipoPorId(ui.tipoSel), dis = canWrite ? "" : "disabled", ms = modelosCfg().filter(m => m.tipo === ui.tipoSel), ets = t ? etapasDoTipo(t.id) : [];
  const usoTipo = id => ({mod:modelosCfg().filter(m => m.tipo === id).length, ped:list("pedidos").filter(p => !pedConcluido(p.id) && itensDe(p).some(i => i.tipo === id)).length});
  const gradeEd = m => { const g = gradeDe(m);
    return `<div class="gr"><span class="gr-t">Grade da sacola</span>${g.map((v, k) => `<label class="pl-p"><small>P${k + 1}</small><input type="number" min="1" value="${v}" data-grv="${m.id}|${k}" aria-label="Peças do pacote ${k + 1}" ${dis}>${canWrite ? `<button type="button" data-grx="${m.id}|${k}" aria-label="Tirar pacote">×</button>` : ""}</label>`).join("")}
      ${canWrite ? `<button type="button" class="pl-add" data-gra="${m.id}">+ pacote</button>` : ""}
      <span class="gr-s">${g.length ? `Sacola de <b>${somaGrade(g)}</b> peças em ${g.length} ${plural(g.length, "pacote", "pacotes")}` : `Sem grade própria: segue ${esc(gradeEfetiva(m.tipo, null).origem)}`}</span></div>`; };
  const lbl = x => (x.ref ? x.ref + " · " : "") + x.nome;
  return {title:"Biblioteca de modelos", mtitle:"Modelos", sub:"Cada modelo com a referência e as etapas dele. Cadastra uma vez e usa em todos os pedidos, de qualquer cor.", body:`
  <div class="tp-g">
    <section class="panel tp-l"><div class="ph2" style="margin-bottom:10px">Modelos<span class="r">${ts.length}</span></div>
      <div class="search" style="margin-bottom:10px">${svg("search")}<input id="bib-q" type="search" placeholder="Buscar referência ou nome…" autocomplete="off"></div>
      <div class="stack" style="gap:6px" id="bib-l">${[...ts].sort((a, b) => cmpNum(lbl(a), lbl(b))).map(x => { const u = usoTipo(x.id); return `<button class="tp-i ${x.id === ui.tipoSel ? "on" : ""}" data-tsel="${x.id}" data-q="${esc(chaveEt(lbl(x)))}"><i style="background:${x.cor || corTipo(x.id)}"></i>${x.ref ? `<span class="bib-ref">${esc(x.ref)}</span>` : ""}<span><b>${esc(x.nome)}</b><small>${etapasDoTipo(x.id).length} etapas${u.ped ? ` · em ${u.ped} ${plural(u.ped, "pedido", "pedidos")} em aberto` : ""}</small></span></button>`; }).join("")}</div>
      <p class="muted" id="bib-vazio" style="display:none;font-size:12.5px;margin:8px 2px">Nenhum modelo com esse nome.</p>
      ${canWrite ? `<form id="f-ntipo" style="display:grid;gap:8px;margin-top:14px;padding-top:14px;border-top:1px solid var(--line)"><b style="font-size:13px">Novo modelo</b><div style="display:grid;grid-template-columns:78px minmax(0,1fr);gap:8px"><input id="nt-r" class="inp" style="min-width:0" placeholder="Ref." autocomplete="off" aria-label="Referência"><input id="nt-n" class="inp" style="min-width:0" placeholder="Nome (ex.: Vestido Midi c/ alça)" required autocomplete="off" aria-label="Nome do modelo"></div><button class="btn pri sm">${svg("plus")} Criar modelo</button></form>` : ""}</section>
    ${t ? `<div class="stack">
    <section class="panel"><div class="ph2" style="margin-bottom:12px;gap:8px">Modelo ${esc(t.ref || t.nome)}
        ${canWrite ? `<span class="r" style="display:flex;gap:6px"><button class="btn sm" data-tsync="1" title="Deixa os pacotes em aberto deste modelo com estas etapas (tira as repetidas)">Atualizar pedidos em aberto</button><button class="btn sm" data-tdup="1" title="Criar um modelo novo com as mesmas etapas">Duplicar</button><button class="btn sm bad" data-tdel="1" aria-label="Excluir modelo">${svg("trash")}</button></span>` : ""}</div>
      <div class="row" style="gap:10px;align-items:flex-end;margin-bottom:12px"><label class="fld" style="flex:0 1 140px"><span>Referência</span><input class="inp" data-tref="1" value="${esc(t.ref || "")}" placeholder="Ex.: 1158" ${dis}></label>
        <label class="fld"><span>Nome do modelo</span><input class="inp" data-tnome="1" value="${esc(t.nome)}" ${dis}></label>
        <span class="fld" style="flex:0 0 auto"><span>Cor no painel</span><span class="tp-cores">${CORES_TIPO.map(c => `<button type="button" class="tp-cor ${c === (t.cor || corTipo(t.id)) ? "on" : ""}" style="background:${c}" data-tcor="${c}" aria-label="Cor" ${dis}></button>`).join("")}</span></span></div>
      <div class="ph2" style="margin:6px 0 4px;font-size:14px">Etapas deste modelo</div>
      <p class="muted" style="margin:0 0 10px;font-size:12.5px">Na ordem em que a peça é costurada. <b>A última é o acabamento</b>: é ela que conta as peças prontas do dia. <b>Feita fora</b>: bordado, estampa… não aparece para as costureiras pegarem; a gestão marca Enviado e Voltou. Mudou aqui? Os pedidos em aberto deste modelo se ajustam na hora (etapa já começada ou concluída fica, para não perder o trabalho).</p>
      <ol class="et-l">${ets.map((e, i) => `<li><span class="et-n">${i + 1}</span><input class="inp" value="${esc(e.nome)}" data-etn="${i}" aria-label="Etapa ${i + 1}" ${dis}>${ets.slice(0, i).some(o => chaveEt(o.nome) === chaveEt(e.nome)) ? `<span class="pill bad" style="font-size:10.5px" title="Esta etapa já está na lista. Tire uma delas no ×.">repetida</span>` : ""}${i === ets.length - 1 ? `<span class="pill ok" style="font-size:10.5px">acabamento</span>` : `<span class="seg-ext" role="group" aria-label="Onde a etapa ${i + 1} é feita"><button type="button" class="${e.externa ? "" : "on"}" data-etext="${i}|0" ${dis}>Na fábrica</button><button type="button" class="${e.externa ? "on ext" : ""}" data-etext="${i}|1" ${dis}>Feita fora</button></span>`}
        ${canWrite ? `<button class="btn sm" data-etm="${i}|-1" ${i === 0 ? "disabled" : ""} aria-label="Subir">↑</button><button class="btn sm" data-etm="${i}|1" ${i === ets.length - 1 ? "disabled" : ""} aria-label="Descer">↓</button><button class="btn sm" data-etx="${i}" ${ets.length < 2 ? "disabled" : ""} aria-label="Tirar etapa">×</button>` : ""}</li>`).join("")}</ol>
      ${canWrite ? `<form id="f-net" class="row" style="margin-top:10px;gap:8px"><input id="ne-n" class="inp" placeholder="Nova etapa (ex.: Pregar elástico)" required autocomplete="off"><select id="ne-pos" class="inp" style="flex:0 1 210px"><option value="antes">antes do acabamento</option><option value="fim">no fim (vira o acabamento)</option></select><button class="btn pri sm">${svg("plus")} Pôr etapa</button></form><div id="ne-av" class="et-av" role="status" aria-live="polite"></div>` : ""}
      <div class="bib-ok">${svg("check")}<span>Aqui não tem sacola, pacote nem grade: isso você monta só no <b>pedido</b>. A cor também vai no pedido, então um modelo serve para todas as cores.</span></div></section>
    </div>` : ""}
  </div>`};
}
function bindProdutos(){
  if (route() !== "produtos") return;
  const t = tipoPorId(ui.tipoSel), salvarT = (fn, ren) => { const ts = tiposCopia(), x = ts.find(y => y.id === ui.tipoSel); if (!x) return; x.etapas = JSON.parse(JSON.stringify(etapasDoTipo(x.id))); fn(x, ts); x.etapas = x.etapas.map((e, i, l) => Object.assign({nome:e.nome}, i === l.length - 1 ? {final:true} : e.externa ? {externa:true} : {}));
    const O = etapasDoTipo(x.id).map(e => Object.assign({}, e)), mudou = JSON.stringify(O.map(e => [e.nome, !!e.final, !!e.externa])) !== JSON.stringify(x.etapas.map(e => [e.nome, !!e.final, !!e.externa]));
    return salvarTipos(ts).then(async () => { if (!mudou) return; const r = await sincronizarEtapasTipo(x.id, x.etapas, O, ren);
      toast(r.pac ? `Etapas salvas e atualizadas em ${r.pac} ${plural(r.pac, "pacote", "pacotes")} em aberto. O app das costureiras já mostra assim.` : "Etapas salvas. Valem também para os pedidos em aberto."); }); };
  const later = fn => (...a) => setTimeout(() => fn(...a), 0);
  $$("[data-tsel]").forEach(b => b.addEventListener("click", () => { ui.tipoSel = b.dataset.tsel; render(); }));
  const bq = $("#bib-q"); if (bq) bq.addEventListener("input", () => { const k = chaveEt(bq.value); let n = 0; $$("#bib-l [data-q]").forEach(b => { const ok = !k || b.dataset.q.includes(k); b.style.display = ok ? "" : "none"; n += ok; }); $("#bib-vazio").style.display = n ? "none" : ""; });
  const tr = $("[data-tref]"); if (tr) tr.addEventListener("change", later(() => { const v = tr.value.trim(); if (v && tiposCfg().some(x => x.id !== ui.tipoSel && chaveEt(x.ref) === chaveEt(v))) { tr.value = (tipoPorId(ui.tipoSel) || {}).ref || ""; return toast(`Já existe um modelo com a referência ${v}.`); } salvarT(x => { if (v) x.ref = v; else delete x.ref; }); }));
  const fnt = $("#f-ntipo"); if (fnt) fnt.addEventListener("submit", e => { e.preventDefault(); const nome = $("#nt-n").value.trim(), ref = ($("#nt-r") || {}).value ? $("#nt-r").value.trim() : ""; if (!nome) return;
    const ts = tiposCopia(); if (ts.some(x => chaveEt(x.nome) === chaveEt(nome) && chaveEt(x.ref) === chaveEt(ref))) return toast("Já existe um modelo com esse nome.");
    if (ref && ts.some(x => chaveEt(x.ref) === chaveEt(ref))) return toast(`Já existe um modelo com a referência ${ref}.`);
    const id = nome.toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 20) || uid(), cor = CORES_TIPO[ts.length % CORES_TIPO.length];
    ts.push(Object.assign({id:ts.some(x => x.id === id) ? id + "_" + uid().slice(0, 4).toUpperCase() : id, nome, cor, etapas:fin(["Preparação","Montagem","Acabamento"])}, ref ? {ref} : {})); ui.tipoSel = ts[ts.length - 1].id; salvarTipos(ts); toast(`Modelo "${nome}" criado. Agora coloque as etapas dele.`); });
  const tn = $("[data-tnome]"); if (tn) tn.addEventListener("change", later(() => { const v = tn.value.trim(); if (v) salvarT(x => x.nome = v); }));
  $$("[data-tcor]").forEach(b => b.addEventListener("click", () => salvarT(x => x.cor = b.dataset.tcor)));
  $$("[data-etn]").forEach(i => i.addEventListener("change", later(() => { const v = i.value.trim(), de = (etapasDoTipo(ui.tipoSel)[+i.dataset.etn] || {}).nome;
    const outras = etapasDoTipo(ui.tipoSel).map(e => e.nome).filter((_, k) => k !== +i.dataset.etn), r = etapaParecida(v, outras);
    if (v && r && r.igual){ i.value = de || ""; return toast(`Já existe a etapa "${r.nome}" neste modelo. O nome não foi mudado.`); }
    if (v) salvarT(x => x.etapas[+i.dataset.etn].nome = v, de ? {de, para:v} : null); })));
  const sinc = $("[data-tsync]"); if (sinc) sinc.addEventListener("click", async () => { sinc.disabled = true; const r = await sincronizarEtapasTipo(ui.tipoSel, etapasDoTipo(ui.tipoSel)); sinc.disabled = false;
    toast(r.pac ? `${r.pac} ${plural(r.pac, "pacote atualizado", "pacotes atualizados")}. Etapas repetidas ou tiradas sumiram do app das costureiras.` : "Os pedidos em aberto já estão iguais a estas etapas."); });
  $$("[data-etext]").forEach(b => b.addEventListener("click", () => { const [i, v] = b.dataset.etext.split("|").map(Number); salvarT(x => { if (v) x.etapas[i].externa = true; else delete x.etapas[i].externa; }); }));
  $$("[data-etm]").forEach(b => b.addEventListener("click", () => { const [i, d] = b.dataset.etm.split("|").map(Number); salvarT(x => { const e = x.etapas.splice(i, 1)[0]; x.etapas.splice(i + d, 0, e); }); }));
  $$("[data-etx]").forEach(b => b.addEventListener("click", () => salvarT(x => x.etapas.splice(+b.dataset.etx, 1))));
  const fne = $("#f-net"); if (fne){ const nomesT = () => etapasDoTipo(ui.tipoSel).map(e => e.nome);
    $("#ne-n").addEventListener("input", () => mostraAvisoEt($("#ne-av"), etapaParecida($("#ne-n").value, nomesT())));
    fne.addEventListener("submit", e => { e.preventDefault(); const v = $("#ne-n").value.trim(), pos = $("#ne-pos").value; if (!v) return; const r = etapaParecida(v, nomesT());
      const add = () => salvarT(x => { if (pos === "fim") x.etapas.push({nome:v}); else x.etapas.splice(Math.max(0, x.etapas.length - 1), 0, {nome:v}); });
      if (r && r.igual){ mostraAvisoEt($("#ne-av"), r); return toast(`A etapa "${r.nome}" já existe neste modelo.`); }
      if (r) return confirmar("Pôr mesmo assim?", `"${v}" é parecida com a etapa "${r.nome}" (nº ${r.i + 1}), que já existe neste modelo. Se for a mesma etapa, não precisa pôr de novo.`, "Pôr mesmo assim", add);
      add(); }); }
  const dup = $("[data-tdup]"); if (dup) dup.addEventListener("click", () => { const ts = tiposCopia(), x = ts.find(y => y.id === ui.tipoSel); const nome = x.nome + " (cópia)", id = (x.id + "_C" + uid().slice(0, 3)).toUpperCase();
    ts.push({id, nome, cor:CORES_TIPO[ts.length % CORES_TIPO.length], etapas:JSON.parse(JSON.stringify(etapasDoTipo(x.id)))}); ui.tipoSel = id; salvarTipos(ts); toast("Modelo duplicado. Ponha a referência, o nome e ajuste as etapas."); });
  const del2 = $("[data-tdel]"); if (del2) del2.addEventListener("click", () => { const id = ui.tipoSel, nM = 0, nP = list("pedidos").filter(p => !pedConcluido(p.id) && itensDe(p).some(i => i.tipo === id)).length;
    if (tiposCfg().length < 2) return toast("Precisa existir pelo menos um modelo.");
    if (nM || nP) return toast(`Não dá para excluir: ${nM ? nM + " produto(s)" : ""}${nM && nP ? " e " : ""}${nP ? nP + " pedido(s) em aberto" : ""} usam este modelo. Conclua ou mude esses pedidos antes.`);
    confirmar("Excluir modelo?", `O modelo "${(t.ref ? t.ref + " · " : "") + t.nome}" e as etapas dele serão apagados. Pedidos já concluídos não mudam.`, "Excluir", () => { ui.tipoSel = null; salvarTipos(tiposCopia().filter(x => x.id !== id)); }, true); });
  // grade do tipo
  const salvarG = fn => { const tid = ui.tipoSel; return Promise.resolve(salvarT(x => { x.grade = gradeDe(x); fn(x.grade); })).then(() => aposMudarGrade({tipo:tid})); };
  $$("[data-tgv]").forEach(i => i.addEventListener("change", later(() => salvarG(g => g[+i.dataset.tgv] = Math.max(1, +i.value | 0)))));
  $$("[data-tgx]").forEach(b => b.addEventListener("click", () => salvarG(g => g.splice(+b.dataset.tgx, 1))));
  $$("[data-tga]").forEach(b => b.addEventListener("click", () => salvarG(g => g.push(g.length ? g[g.length - 1] : (S.config.pecasPacote || 8)))));
  // produtos
  const upd = (id, fn) => salvarModelos(ms => ms.map(m => m.id === id ? (fn(m), m) : m));
  // mudou o nome ou a referência do produto: os pedidos em aberto e o app das costureiras passam a mostrar o nome novo
  const renomearProd = async (id, fn) => { const m0 = modelosCfg().find(m => m.id === id); if (!m0) return; const antes = modeloLabel(m0), m1 = Object.assign({}, m0); fn(m1); const depois = modeloLabel(m1);
    await upd(id, fn); if (antes === depois) return;
    const nA = new Set([antes.toLowerCase(), m0.nome.toLowerCase()]); let n = 0;
    for (const p of list("pedidos")){ if (pedConcluido(p.id)) continue;
      const its = itensDe(p); if (!its.some(i => nA.has(String(i.modelo || "").toLowerCase()))) continue;
      await patch("pedidos", p.id, Object.assign({itens: its.map(i => nA.has(String(i.modelo || "").toLowerCase()) ? Object.assign({}, i, {modelo:depois}) : i)}, nA.has(String(p.modelo || "").toLowerCase()) ? {modelo:depois} : {}));
      for (const x of list("sacolas").filter(x => x.pedidoId === p.id && nA.has(String(x.modelo || "").toLowerCase()))){ await mudarSacola(x.id, r => Object.assign(r, {modelo:depois})); n++; }
    }
    if (n) toast(`Nome atualizado em ${n} ${plural(n, "pacote", "pacotes")} dos pedidos em aberto. O app já mostra "${depois}".`); };
  $$("[data-mref]").forEach(i => i.addEventListener("change", later(() => renomearProd(i.dataset.mref, m => m.ref = i.value.trim()))));
  $$("[data-mnome]").forEach(i => i.addEventListener("change", later(() => { const v = i.value.trim(); if (v) renomearProd(i.dataset.mnome, m => m.nome = v); })));
  const updG = (id, fn) => Promise.resolve(upd(id, fn)).then(() => aposMudarGrade({modelo:id}));
  $$("[data-mtipo]").forEach(i => i.addEventListener("change", () => { upd(i.dataset.mtipo, m => m.tipo = i.value); toast(`Produto movido para ${TIPO_NOME[i.value]}.`); }));
  $$("[data-mdel]").forEach(b => b.addEventListener("click", () => confirmar("Excluir produto?", "Os pedidos que já existem não mudam.", "Excluir", () => salvarModelos(ms => ms.filter(m => m.id !== b.dataset.mdel)), true)));
  $$("[data-grv]").forEach(i => i.addEventListener("change", later(() => { const [id, k] = i.dataset.grv.split("|"); updG(id, m => { m.grade = gradeDe(m); m.grade[+k] = Math.max(1, +i.value | 0); }); })));
  $$("[data-grx]").forEach(b => b.addEventListener("click", () => { const [id, k] = b.dataset.grx.split("|"); updG(id, m => { m.grade = gradeDe(m); m.grade.splice(+k, 1); }); }));
  $$("[data-gra]").forEach(b => b.addEventListener("click", () => updG(b.dataset.gra, m => { const g = gradeDe(m); g.push(g.length ? g[g.length - 1] : 8); m.grade = g; })));
  const fnp = $("#f-nprod"); if (fnp){ const lerG = () => $("#np2-g").value.split(/[^0-9]+/).map(x => +x).filter(x => x > 0);
    $("#np2-g").addEventListener("input", () => { const g = lerG(); $("#np2-p").textContent = g.length ? `Sacola de ${somaGrade(g)} peças: ${g.map((v, k) => `P${k + 1} ${v}`).join(" · ")}` : ""; });
    fnp.addEventListener("submit", e => { e.preventDefault(); const nome = $("#np2-n").value.trim(), ref = $("#np2-r").value.trim(); if (!nome) return;
      // repetido = mesmo nome e mesma ref. no MESMO tipo. Avisa e deixa cadastrar mesmo assim (não bloqueia).
      const igual = m => chaveEt(m.nome) === chaveEt(nome) && chaveEt(m.ref) === chaveEt(ref), noTipo = modelosCfg().find(m => m.tipo === ui.tipoSel && igual(m));
      const cad = () => { salvarModelos(ms => ms.concat({id:uid(), ref, nome, tipo:ui.tipoSel, grade:lerG()})); toast(`Produto "${nome}" cadastrado em ${TIPO_NOME[ui.tipoSel]}.`); };
      if (noTipo) return confirmar("Produto igual neste tipo", `Já existe "${(noTipo.ref ? noTipo.ref + " · " : "") + noTipo.nome}" em ${TIPO_NOME[ui.tipoSel]}. Se for para ter mais uma sacola igual, não precisa cadastrar: no Novo pedido ponha 2 sacolas (ou use Repetir). Cadastrar mesmo assim?`, "Cadastrar mesmo assim", cad);
      cad(); }); }
}
function vRelFin(){
  const m0 = new Date(); m0.setDate(1); m0.setHours(0,0,0,0); const ls = list("lancamentos");
  const rec = ls.filter(l => l.tipo==="receber"), pag = ls.filter(l => l.tipo==="pagar");
  const recMes = rec.filter(l => l.pago && l.pagoEm >= m0.getTime()), pagMes = pag.filter(l => l.pago && l.pagoEm >= m0.getTime());
  const soma = a => a.reduce((x,l) => x + l.valor, 0), vencRec = rec.filter(l => !l.pago && diasAte(l.vencimento) < 0);
  const noPrazo = rec.filter(l => l.pago).filter(l => dayKey(l.pagoEm) <= l.vencimento).length, pagos = rec.filter(l => l.pago).length;
  const cats = {}; pag.forEach(l => cats[l.categoria||"Outros"] = (cats[l.categoria||"Outros"]||0) + l.valor); const cm = Math.max(1, ...Object.values(cats));
  return {title:"Relatório Financeiro", mtitle:"Relatórios", sub:"Indicadores do mês e despesas por categoria", body:`
  <div class="kpis k4">${kpi("trend","ok","Recebido no mês", brl(soma(recMes)))}${kpi("down","bad","Pago no mês", brl(soma(pagMes)))}${kpi("wallet","acc","Resultado do mês", brl(soma(recMes) - soma(pagMes)))}${kpi("alert","warn","Inadimplência", brl(soma(vencRec)), `${vencRec.length} ${plural(vencRec.length,"recebimento vencido","recebimentos vencidos")}`)}</div>
  <div class="g-2"><section class="panel"><div class="ph2">Indicadores</div><div class="tbl-wrap"><table><tbody>
    <tr><td>Recebimentos no prazo</td><td class="r num"><b>${pagos ? Math.round(noPrazo/pagos*100) : 0}%</b></td></tr><tr><td>Ticket médio por recebimento</td><td class="r num"><b>${brl(rec.length ? soma(rec)/rec.length : 0)}</b></td></tr>
    <tr><td>Contas a receber em aberto</td><td class="r num"><b>${brl(soma(rec.filter(l => !l.pago)))}</b></td></tr><tr><td>Contas a pagar em aberto</td><td class="r num"><b>${brl(soma(pag.filter(l => !l.pago)))}</b></td></tr></tbody></table></div></section>
  <section class="panel"><div class="ph2">Despesas por categoria</div><div class="hbars">${Object.entries(cats).sort((a,b)=>b[1]-a[1]).map(([c,v]) => `<div><span>${esc(c)}</span><span class="t"><i style="width:${v/cm*100}%"></i></span><span class="v num" style="width:auto">${brl(v)}</span></div>`).join("") || '<span class="muted">Sem despesas.</span>'}</div></section></div>`};
}
function modalOcorrencia(cidFix, ocId){
  const ed = ocId ? S.ocorrencias[ocId] : null; if (ed) cidFix = null;
  const cs = ed ? costList() : ativas(); if (!cs.length){ toast("Cadastre costureiras primeiro."); return; }
  let tipos = cidFix ? ["Problema na máquina","Falta de material","Atestado / saúde","Atraso","Outro"] : ["Falta","Hora extra","Atraso","Atestado / saúde","Problema na máquina","Falta de material","Outro"];
  if (ed && ed.tipo && !tipos.includes(ed.tipo)) tipos = tipos.concat(ed.tipo);
  $("#modal").innerHTML = `<div class="scrim ${cidFix?"sheet":""}" data-close="1"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="oc-t">${cidFix?'<div class="grab"></div>':""}<h3 id="oc-t">${ed ? "Editar ocorrência" : "Registrar ocorrência"}</h3>
    <form id="f-oc" style="display:grid;gap:12px">${cidFix ? "" : `<label class="fld"><span>Costureira</span><select id="oc-c">${cs.map(c => `<option value="${c.id}" ${ed && ed.costureira === c.id ? "selected" : ""}>${esc(c.nome)}</option>`).join("")}</select></label>`}
      <div class="row"><label class="fld"><span>Tipo</span><select id="oc-t2">${tipos.map(t => `<option ${ed && ed.tipo === t ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label><label class="fld"><span>Data</span><input id="oc-d" type="date" value="${dayKey(ed ? ed.data : now())}"></label>${cidFix?"":`<label class="fld" style="flex:0 1 110px"><span>Horas</span><input id="oc-h" type="number" step="0.5" min="0" placeholder="0" value="${ed && ed.horas ? ed.horas : ""}"></label>`}</div>
      <label class="fld"><span>Descrição</span><input id="oc-o" placeholder="Descreva o que aconteceu" autocomplete="off" value="${esc(ed ? ed.obs || "" : "")}"></label>
      <div class="acts"><button type="button" class="btn" data-close="1">Cancelar</button><button class="btn pri">${ed ? "Salvar" : "Registrar"}</button></div></form></div></div>`;
  $("#f-oc").addEventListener("submit", e => { e.preventDefault(); const d = ed && $("#oc-d").value === dayKey(ed.data) ? ed.data : $("#oc-d").value === dayKey(now()) ? now() : new Date($("#oc-d").value + "T12:00:00").getTime();
    if (ed){ patch("ocorrencias", ocId, {costureira:$("#oc-c").value, tipo:$("#oc-t2").value, data:d, horas:+($("#oc-h").value) || 0, obs:$("#oc-o").value.trim()}); closeModal(); toast("Ocorrência atualizada."); return; }
    put("ocorrencias", uid(), {costureira: cidFix || $("#oc-c").value, tipo:$("#oc-t2").value, data:d, horas: cidFix ? 0 : (+($("#oc-h").value)||0), obs:$("#oc-o").value.trim(), origem: cidFix ? "costureira" : "gestao"}); closeModal(); toast("Ocorrência registrada."); });
  bindClose();
}

/* ---------- Configurações ---------- */
function vConfig(){
  const cs = costList(), dis = canWrite ? "" : "disabled", et = etapasCfg();
  return {title:"Configurações", sub:"Costureiras, atividades de cada sacola, meta de produção e dados do sistema", body:`<div class="g-main">
    <div class="stack">
    <section class="panel"><div class="ph2">${svg("users")} Costureiras<span class="r">${ativas().length} ativas</span></div>
      <div class="tbl-wrap"><table><thead><tr><th>Costureira</th><th>Agora</th><th class="r">Ações</th></tr></thead><tbody>${cs.map(c => { const [st, a] = estadoCost(c.id);
        return `<tr><td><span style="display:inline-flex;gap:9px;align-items:center">${avatar(c.id,28)}<b style="font-weight:600">${esc(c.nome)}</b></span></td><td>${c.ativa===false ? pill("idle","Inativa") : st==="andamento" ? pill("ok", a.codigo + " · " + a.etapa) : st==="pausada" ? pill("warn", (a.pausaMotivo||"Pausa") + " · " + a.codigo) : pill("idle","Sem atividade")}</td>
        <td class="r nw"><button class="btn sm" data-renc="${c.id}" ${dis}>Renomear</button> <button class="btn sm ${c.dona ? "pri" : ""}" data-donac="${c.id}" title="Dona: aparece no app dela um botão para abrir a gestão (com login)" ${dis}>${c.dona ? "★ Dona" : "Dona"}</button> <button class="btn sm" data-togc="${c.id}" ${dis}>${c.ativa===false?"Ativar":"Desativar"}</button></td></tr>`; }).join("") || '<tr><td colspan="3" class="muted">Nenhuma costureira cadastrada.</td></tr>'}</tbody></table></div>
      ${canWrite?`<form id="f-nc" class="row" style="margin-top:14px"><label class="fld"><span>Nome da costureira</span><input id="nc-n" placeholder="Ex.: Maria Silva" required autocomplete="off"></label><button class="btn pri">${svg("plus")} Adicionar</button></form>`:""}
      <p class="muted" style="font-size:12px;margin:10px 0 0">As costureiras não precisam de usuário nem senha. No app da produção elas só tocam no próprio nome ao começar uma atividade.</p></section>
    <section class="panel"><div class="ph2">${svg("shirt")} Tipos de pedido, etapas e produtos</div>
      <p class="muted" style="margin:0 0 12px;font-size:12.5px">Em uma tela só: crie os tipos de pedido, organize as etapas de cada um, cadastre os produtos e a grade da sacola (quantas peças em cada pacote).</p>
      <div class="row" style="gap:8px;flex-wrap:wrap">${tiposCfg().map(x => `<span class="pill" style="background:${x.cor || corTipo(x.id)}1f;color:${x.cor || corTipo(x.id)}">${esc(x.nome)} · ${etapasDoTipo(x.id).length} etapas</span>`).join("")}</div>
      <div style="margin-top:12px"><a class="btn pri" href="#produtos">Abrir Biblioteca de modelos</a></div></section>
    </div>
    <div class="stack">
      <section class="panel"><div class="ph2">${svg("trend")} Meta e sacolas</div><p class="muted" style="margin:0 0 12px;font-size:12.5px">A gestão ajusta quando quiser. Vale a partir do momento em que salvar.</p>
        <form id="f-meta" style="display:grid;gap:14px">
          <div class="cfg-b"><b>Meta da fábrica</b>
            <div class="row"><label class="fld"><span>Meta da fábrica por dia (peças prontas)</span><input id="cf-meta" type="number" min="1" value="${S.config.meta||450}" ${dis}></label></div>
            <p class="muted cfg-h">A meta é só da fábrica: conta as peças prontas do dia (pacotes com todas as etapas concluídas). Não existe meta individual por costureira.</p>
            <p class="muted cfg-h" id="cf-meta-h"></p></div>
          <div class="cfg-b"><b>Sacolas e pacotes</b>
            <div class="row"><label class="fld"><span>Peças por sacola (tipos sem grade)</span><input id="cf-ps" type="number" min="1" value="${S.config.pecasSacola||49}" ${dis}></label><label class="fld"><span>Peças por pacote (tipos sem grade)</span><input id="cf-pp" type="number" min="1" value="${S.config.pecasPacote||8}" ${dis}></label></div>
            <p class="muted cfg-h" id="cf-div-h"></p></div>
          <div class="cfg-b"><b>Dias e horas de trabalho</b><span class="muted cfg-h">Usados na previsão de entrega e no planejamento das semanas.</span>
            <div class="row"><label class="fld"><span>Dias de trabalho</span><select id="cf-dias" ${dis}><option value="5" ${diasSemanaCfg()===5?"selected":""}>Segunda a sexta</option><option value="6" ${diasSemanaCfg()===6?"selected":""}>Segunda a sábado</option><option value="7" ${diasSemanaCfg()===7?"selected":""}>Segunda a domingo</option></select></label><label class="fld"><span>Horas de costura por dia</span><input id="cf-horas" type="number" min="1" max="12" step="0.5" value="${S.config.horasDia || 8}" ${dis}></label></div></div>
          <div><button class="btn pri" ${dis}>Salvar meta e sacolas</button></div></form></section>
      <section class="panel"><div class="ph2">${svg("clock")} Pausas da fábrica</div><p class="muted" style="margin:0 0 12px;font-size:12.5px">Horários em que todo mundo para (almoço, café). Nesses horários o tempo das etapas em andamento <b>não conta</b> e o app das costureiras mostra a pausa sozinho, sem ninguém precisar tocar em nada. Vale todo dia de trabalho.</p>
        <div class="stack" style="gap:8px">${PZ().map((p, i) => `<div class="row pz-r" style="align-items:flex-end;gap:8px"><label class="fld" style="flex:1 1 160px"><span>Nome</span><input class="inp" value="${esc(p.nome || "")}" data-pzn="${i}" placeholder="Almoço" ${dis}></label><label class="fld" style="flex:0 1 120px"><span>Das</span><input type="time" value="${esc(p.de || "")}" data-pzd="${i}" ${dis}></label><label class="fld" style="flex:0 1 120px"><span>Até</span><input type="time" value="${esc(p.ate || "")}" data-pza="${i}" ${dis}></label>${canWrite ? `<button class="btn sm" data-pzx="${i}" aria-label="Tirar a pausa ${esc(p.nome || "")}">${svg("trash")}</button>` : ""}</div>`).join("") || `<span class="muted" style="font-size:12.5px">Nenhuma pausa programada.</span>`}
        ${canWrite ? `<div><button class="btn" data-pzadd>${svg("plus")} Pôr pausa</button></div>` : ""}</div></section>
      <section class="panel"><div class="ph2">${svg("phone")} App da produção</div><p class="muted" style="margin:0 0 12px;font-size:12.5px">Link que abre direto nas sacolas, sem login, no celular ou no tablet da fábrica.</p><a class="btn pri" href="#costureira">${svg("phone")} Ver link e QR code</a></section>
      <section class="panel"><div class="ph2">${svg("alert")} Avisos das costureiras</div><p class="muted" style="margin:0 0 12px;font-size:12.5px">Quando uma costureira avisa um problema (máquina parada, falta de material…), o sistema toca um som e mostra uma notificação, com o sistema aberto no computador ou no celular.</p>
        <div class="row">${"Notification" in window && Notification.permission === "granted" ? pill("ok", "Notificações ativadas") : `<button class="btn pri" data-act="ativar-avisos">${svg("alert")} Ativar notificações</button>`}<button class="btn" data-act="testar-aviso">Testar som</button>
        <label style="display:flex;gap:8px;align-items:center;font-size:13.5px"><input type="checkbox" id="cf-som" ${S.config.avisoSom !== false ? "checked" : ""} ${dis}> Tocar som</label></div></section>
      <section class="panel"><div class="ph2">${svg("file")} Empresa e orçamentos</div><p class="muted" style="margin:0 0 12px;font-size:12.5px">Aparecem no PDF do orçamento enviado ao cliente.</p>
        <form id="f-emp" style="display:grid;gap:10px">${(e => `<label class="fld"><span>Nome da empresa</span><input id="em-n" value="${esc(e.nome||"")}" placeholder="Confecção Modelo" ${dis}></label>
          <div class="row"><label class="fld"><span>CNPJ ou CPF</span><input id="em-d" value="${esc(e.doc||"")}" ${dis}></label><label class="fld"><span>Telefone / WhatsApp</span><input id="em-t" value="${esc(e.telefone||"")}" ${dis}></label></div>
          <div class="row"><label class="fld"><span>E-mail</span><input id="em-e" value="${esc(e.email||"")}" ${dis}></label><label class="fld"><span>Cidade</span><input id="em-c" value="${esc(e.cidade||"")}" ${dis}></label></div>
          <div class="row"><label class="fld"><span>Validade (dias)</span><input id="em-val" type="number" min="1" value="${S.config.orcValidade||15}" ${dis}></label><label class="fld"><span>Prazo de entrega (dias)</span><input id="em-pz" type="number" min="1" value="${S.config.orcPrazo||20}" ${dis}></label></div>
          <label class="fld"><span>Condições de pagamento padrão</span><input id="em-cond" value="${esc(S.config.orcCondicoes || COND_PADRAO)}" ${dis}></label>`)(S.config.empresa || {})}
          <div><button class="btn pri" ${dis}>Salvar</button></div></form></section>
      <section class="panel"><div class="ph2">${svg("down")} Cópia de segurança</div>
        <p class="muted" style="margin:0 0 12px;font-size:12.5px">Baixe uma cópia de tudo (pedidos, sacolas, costureiras, clientes, orçamentos, financeiro, qualidade e configurações) e guarde no computador ou no Google Drive. Recomendado: <b>uma vez por semana</b>.</p>
        ${(u => `<p style="margin:0 0 12px;font-size:13px">${u ? `Última cópia: <b>${dBRy(dayKey(u))} ${hm(u)}</b>${now() - u > 7*DAY ? ' <span class="pill warn">passou de uma semana</span>' : ' <span class="pill ok">em dia</span>'}` : '<span class="pill warn">Nenhuma cópia feita ainda</span>'}</p>`)(S.config.ultimoBackup)}
        <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn pri" data-act="backup-json">${svg("down")} Baixar cópia de tudo</button><button class="btn" data-act="backup-xls">${svg("file")} Baixar em Excel (para consulta)</button>
          ${canWrite ? `<label class="btn" style="cursor:pointer">${svg("up")} Restaurar de uma cópia<input type="file" id="f-restaura" accept=".json,application/json" hidden></label>` : ""}</div>
        <p class="muted" style="margin:10px 0 0;font-size:12px">A cópia de tudo (.json) serve para restaurar o sistema. O Excel é só para consultar e conferir.</p></section>
      <section class="panel"><div class="ph2">${svg("box")} Dados do sistema</div><p class="muted" style="margin:0 0 12px;font-size:12.5px">Carregue um exemplo para apresentar o sistema, ou apague tudo antes de começar a usar com a equipe.</p>
        <div class="row">${canWrite?'<button class="btn" data-act="exemplo">Carregar dados de exemplo</button><button class="btn bad" data-act="apagar">Apagar todos os dados</button>':'<span class="muted">Seu acesso é só de leitura.</span>'}</div></section>
    </div></div>`};
}

/* ---------- aviso de costureira: som + notificação no computador/celular da gestão ---------- */
function bip(){ try { const C = new (window.AudioContext || window.webkitAudioContext)(); [0, .22].forEach(t0 => { const o = C.createOscillator(), g = C.createGain(); o.frequency.value = 880; o.connect(g); g.connect(C.destination);
  g.gain.setValueAtTime(.0001, C.currentTime + t0); g.gain.exponentialRampToValueAtTime(.3, C.currentTime + t0 + .02); g.gain.exponentialRampToValueAtTime(.0001, C.currentTime + t0 + .18); o.start(C.currentTime + t0); o.stop(C.currentTime + t0 + .2); }); } catch(e){} }
function avisoNovo(o){
  const t = `${o.tipo}: ${cName(o.costureira)}`, b = (o.sacola ? o.sacola + " · " : "") + (o.obs || "Aviso pelo app da produção");
  if (S.config.avisoSom !== false) bip(); toast("⚠ " + t);
  try { if ("Notification" in window && Notification.permission === "granted" && document.hidden) new Notification("Modelo · " + t, {body:b, icon:"/icon-192.png", tag:"aviso-" + o.data}); } catch(e){}
}
async function ativarAvisos(){
  if (!("Notification" in window)){ toast("Este navegador não mostra notificações. O som continua funcionando."); return; }
  const r = await Notification.requestPermission(); toast(r === "granted" ? "Pronto! Os avisos das costureiras vão aparecer mesmo com o sistema em segundo plano." : "As notificações foram bloqueadas no navegador. O som continua funcionando.");
  if (r === "granted") bip(); render();
}

/* ---------- App da produção (link sem login) ---------- */
const linkProducao = () => PROD_TOKEN ? location.origin + "/producao?k=" + PROD_TOKEN : "";
async function novoTokenProducao(){
  const a = new Uint8Array(12); crypto.getRandomValues(a); const t = Array.from(a, b => b.toString(36).padStart(2,"0")).join("").slice(0,20);
  if (MODE !== "db"){ toast("O app da produção funciona com o sistema conectado ao banco."); return; }
  const {error} = await sb.from("config").upsert({id:"producao", data:{token:t, criado:now()}});
  if (error){ fail(error); return; } PROD_TOKEN = t; render(); toast("Link novo criado. O link antigo parou de funcionar.");
}
function vAppProducao(){
  const L = linkProducao(), livres = atvList().filter(a => a.status === "livre" && !a.externa).length, emAnd = atvList().filter(a => a.status === "andamento" || a.status === "pausada").length;
  const passos = [["1","Cada costureira lê o QR code com a câmera do próprio celular."],["2","Na primeira vez, ela toca no próprio nome. O celular guarda."],["3","Para virar um ícone: no Android, menu ⋮ → “Adicionar à tela inicial”; no iPhone, botão Compartilhar → “Adicionar à Tela de Início”. Aparece o ícone da Modelo e o app abre em tela cheia."],["4","Ela pega uma atividade, marca as peças, pausa e conclui. Problemas vão pelo botão “Avisar a gestão”."]];
  return {title:"App da produção", sub:"Celular ou tablet da fábrica · sem login · abre direto nas sacolas e atividades", body:`<div class="g-main">
    <section class="panel"><div class="ph2">${svg("phone")} Link do app</div>
      ${MODE !== "db" ? `<p class="muted">Conecte o sistema ao banco para gerar o link do app da produção.</p>` : L ? `
      <div style="display:flex;gap:20px;flex-wrap:wrap;align-items:flex-start">
        <div id="qr" style="background:#fff;padding:12px;border:1px solid var(--line);border-radius:12px;width:204px;height:204px;display:grid;place-items:center" aria-label="QR code do app da produção"></div>
        <div style="flex:1;min-width:240px;display:grid;gap:12px">
          <label class="fld"><span>Endereço</span><input id="pl-url" readonly value="${esc(L)}" style="font-size:13px"></label>
          <div class="row"><button class="btn pri" data-pl="copiar">${svg("copy")} Copiar link</button><a class="btn" href="${esc(L)}" target="_blank" rel="noopener">${svg("eye")} Abrir o app</a></div>
          <p class="muted" style="margin:0;font-size:12px">Quem tiver este link consegue registrar produção. Se ele vazar, gere um novo: o antigo para de funcionar na hora.</p>
          ${canWrite ? `<div><button class="btn bad sm" data-pl="novo">Gerar link novo</button></div>` : ""}
        </div></div>` : `<p class="muted" style="margin:0 0 12px">Ainda não existe um link para a produção.</p>${canWrite ? `<button class="btn pri" data-pl="novo">${svg("plus")} Criar link do app</button>` : ""}`}
    </section>
    <div class="stack">
      <section class="panel"><div class="ph2">Como usar</div><div class="stack" style="gap:10px">${passos.map(([n,t]) => `<div style="display:flex;gap:10px;align-items:flex-start"><span class="ic sq k-acc" style="width:26px;height:26px;font-weight:700;font-size:12px">${n}</span><span style="font-size:13.5px">${t}</span></div>`).join("")}</div></section>
      ${L ? `<section class="panel"><div class="ph2">${svg("live")} Painel para TV</div><p class="muted" style="margin:0 0 12px;font-size:12.5px">Abra numa TV ou monitor da fábrica: mostra a meta do dia, quem está produzindo, pausas, avisos e pedidos. Atualiza sozinho.</p><div class="row"><a class="btn pri" href="${esc(L.replace("/producao?", "/painel?"))}" target="_blank" rel="noopener">${svg("eye")} Abrir o painel</a><button class="btn" data-pl="copiar-painel">${svg("copy")} Copiar link</button></div></section>` : ""}
      <section class="panel"><div class="ph2">Agora no app</div><div class="kpis" style="grid-template-columns:1fr 1fr;gap:8px">${[["Atividades livres", livres],["Em andamento", emAnd]].map(([l,v]) => `<div class="kpi" style="background:var(--surface-2);border:0;padding:10px 12px"><div class="l">${l}</div><div class="v num" style="font-size:22px;margin-top:2px">${v}</div></div>`).join("")}</div></section>
    </div></div>`};
}
async function desenharQR(){
  const el = $("#qr"), L = linkProducao(); if (!el || !L) return;
  try { el.innerHTML = QR.svg(L, {borda:1, tam:180}); }   // gerado aqui mesmo (qr.js), funciona sem internet
  catch(e){ el.innerHTML = '<span class="muted" style="font-size:12px;text-align:center">Não consegui gerar o QR code</span>'; }
}
function modalRenomear(cid){
  $("#modal").innerHTML = `<div class="scrim" data-close="1"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="rn-t"><h3 id="rn-t">Renomear costureira</h3>
    <form id="f-rn" style="display:grid;gap:12px"><label class="fld"><span>Nome</span><input id="rn-n" value="${esc(S.costureiras[cid].nome)}" required autocomplete="off"></label>
    <div class="acts"><button type="button" class="btn" data-close="1">Cancelar</button><button class="btn pri">Salvar</button></div></form></div></div>`;
  $("#f-rn").addEventListener("submit", e => { e.preventDefault(); const n = $("#rn-n").value.trim(); if (!n) return; patch("costureiras", cid, {nome:n}); closeModal(); toast("Nome atualizado."); });
  bindClose();
}

/* ================= modais gerais ================= */
function closeModal(){ $("#modal").innerHTML = ""; }
function bindClose(){ $$("#modal [data-close]").forEach(el => el.addEventListener("click", e => { if (e.target === el || el.tagName === "BUTTON") closeModal(); })); }
function confirmar(titulo, texto, botao, fn, perigo){
  $("#modal").innerHTML = `<div class="scrim" data-close="1"><div class="modal" role="dialog" aria-modal="true"><h3>${esc(titulo)}</h3><p style="margin:0;color:var(--fg-2)">${esc(texto)}</p><div class="acts"><button class="btn" data-close="1">Cancelar</button><button class="btn ${perigo?"bad":"pri"}" id="ok">${esc(botao)}</button></div></div></div>`;
  $("#ok").addEventListener("click", async () => { closeModal(); await fn(); }); bindClose();
}
function menuSheet(){
  const it = [["inicio","Início","home"],["tempo-real","Tempo real","live"],["sacolas","Sacolas e pacotes","bag"],["cronograma","Pedidos e liberação","cal"],["semanas","Grupos semanais","wallet"],["quadro","Quadro de costura","grid"],["qualidade","Qualidade","shield"],["retrabalho","Retrabalho","swap"],["orcamentos","Orçamentos","file"],["clientes","Clientes","users"],["fin-pagar","Contas a pagar","down"],["fin-receber","Contas a receber","trend"],["conciliacao","Conciliação bancária","bank"],["rel-gerencial","Relatórios","chart"],["rel-pagamento","Pagamento das costureiras","wallet"],["historico","Histórico de alterações","clock"],["produtos","Tipos e produtos","shirt"],["config","Configurações","gear"],["costureira","App da produção","phone"]];
  $("#modal").innerHTML = `<div class="scrim sheet" data-close="1"><div class="modal" role="dialog" aria-modal="true" aria-label="Menu"><div class="grab"></div>${it.map(([k,l,ic]) => `<a href="#${k}" style="display:flex;gap:12px;align-items:center;padding:11px 6px;color:var(--fg);text-decoration:none;font-weight:500">${svg(ic)}${l}</a>`).join("")}</div></div>`;
  bindClose();
}
/* ================= exportações ================= */
const libs = {};
function loadLib(url){ return libs[url] || (libs[url] = new Promise((ok, no) => { const s = document.createElement("script"); s.src = url; s.onload = ok; s.onerror = () => { delete libs[url]; no(new Error("load")); }; document.head.appendChild(s); })); }
/* ---------- cópia de segurança: baixar tudo (.json para restaurar, .xlsx para consultar) e restaurar ---------- */
const NOME_COL = {pedidos:"Pedidos", sacolas:"Pacotes", clientes:"Clientes", costureiras:"Costureiras", orcamentos:"Orçamentos", lancamentos:"Financeiro", extrato:"Extrato", inspecoes:"Qualidade", ocorrencias:"Ocorrências"};
async function marcarBackup(){ if (canWrite) await put("config", "geral", Object.assign({}, S.config, {ultimoBackup:now()})); }
async function backupJson(){
  const dados = {}; COLS.forEach(c => dados[c] = JSON.parse(JSON.stringify(S[c] || {})));
  const cp = {app:"modelo-producao", versao:1, criadoEm:new Date().toISOString(), por:userName || "", dados, config:{geral:JSON.parse(JSON.stringify(S.config)), auditoria:AUD}};
  const n = COLS.reduce((a, c) => a + Object.keys(dados[c]).length, 0);
  await salvar(`copia-demo-${dayKey(now())}.json`, new Blob([JSON.stringify(cp)], {type:"application/json"}));
  await marcarBackup(); auditarTxt(`Baixou a cópia de segurança (${n} registros)`); toast(`Cópia baixada com ${fmtN(n)} registros. Guarde o arquivo num lugar seguro.`);
}
async function backupXls(){
  const cel = v => v == null ? "" : typeof v === "object" ? JSON.stringify(v).slice(0, 30000) : v;
  const sheets = COLS.filter(c => Object.keys(S[c] || {}).length).map(c => { const rows = Object.entries(S[c]), ks = [...new Set(rows.flatMap(([, d]) => Object.keys(d || {})))].filter(k => !["hist","fotos","v"].includes(k));
    return [NOME_COL[c] || c, [["id", ...ks], ...rows.map(([id, d]) => [id, ...ks.map(k => cel(d[k]))])], [16, ...ks.map(() => 18)]]; });
  if (!sheets.length) return toast("Ainda não há dados para copiar.");
  await xlsx(`copia-demo-${dayKey(now())}`, sheets); await marcarBackup();
}
async function restaurar(file){
  let cp; try { cp = JSON.parse(await file.text()); } catch(e){ return toast("Esse arquivo não é uma cópia do sistema."); }
  if (!cp || cp.app !== "modelo-producao" || !cp.dados) return toast("Esse arquivo não é uma cópia do sistema Modelo.");
  const n = COLS.map(c => [c, Object.keys(cp.dados[c] || {}).length]).filter(([, k]) => k);
  confirmar("Restaurar a cópia?", `Cópia de ${new Date(cp.criadoEm).toLocaleString("pt-BR")}: ${n.map(([c, k]) => `${k} ${(NOME_COL[c] || c).toLowerCase()}`).join(", ")}. Os registros da cópia voltam como estavam; o que foi criado depois da cópia continua no sistema.`, "Restaurar", async () => {
    try {
      if (MODE === "db"){ for (const c of COLS){ const rows = Object.entries(cp.dados[c] || {}).map(([id, data]) => ({id, data})); for (let i = 0; i < rows.length; i += 200){ const {error} = await sb.from(c).upsert(rows.slice(i, i + 200)); if (error) throw error; } toast(`Restaurando ${(NOME_COL[c] || c).toLowerCase()}…`); }
        if (cp.config && cp.config.geral) await sb.from("config").upsert({id:"geral", data:Object.assign({}, cp.config.geral, {ultimoBackup:S.config.ultimoBackup || null})});
        await carregarTudo(); }
      else { COLS.forEach(c => Object.assign(S[c], cp.dados[c] || {})); if (cp.config && cp.config.geral) S.config = Object.assign({}, cp.config.geral); touch(); saveLocal(); }
      auditarTxt(`Restaurou a cópia de ${dBRy(dayKey(new Date(cp.criadoEm).getTime()))}`); render(); toast("Cópia restaurada.");
    } catch(e){ console.error(e); toast("Não consegui restaurar: " + (e.message || "erro")); } }, true);
}
async function salvar(filename, data){
  try { const blob = data instanceof Blob ? data : new Blob([data]); const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); }
  catch(e){ toast("O arquivo não foi salvo."); }
}
async function xlsx(nome, sheets){
  try { await loadLib("https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"); } catch(e){ toast("Não consegui carregar o gerador de Excel. Verifique a conexão."); return; }
  const wb = XLSX.utils.book_new(); sheets.forEach(([n, aoa, w]) => { const ws = XLSX.utils.aoa_to_sheet(aoa); if (w) ws["!cols"] = w.map(x => ({wch:x})); XLSX.utils.book_append_sheet(wb, ws, n); });
  await salvar(nome + ".xlsx", new Uint8Array(XLSX.write(wb, {bookType:"xlsx", type:"array"})));
}
async function pdf(nome, titulo, sub, head, body, kpis){
  try { await loadLib("https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"); } catch(e){ toast("Não consegui carregar o gerador de PDF. Verifique a conexão."); return; }
  const doc = new window.jspdf.jsPDF({orientation:"landscape", unit:"mm", format:"a4"}), W = 297, M = 14; let y;
  doc.setFillColor(10,26,51); doc.rect(0,0,W,22,"F"); doc.setTextColor(255,255,255); doc.setFont("helvetica","bold"); doc.setFontSize(15); doc.text(empNome(), M, 14);
  doc.setFont("helvetica","normal"); doc.setFontSize(9); doc.text("Sistema de Produção e Costura", M + doc.getTextWidth(empNome()) * 15 / doc.getFontSize() + 6, 14); doc.text("Gerado em " + new Date().toLocaleString("pt-BR"), W-M, 14, {align:"right"});
  y = 34; doc.setTextColor(13,27,51); doc.setFont("helvetica","bold"); doc.setFontSize(16); doc.text(titulo, M, y); y += 6; doc.setFont("helvetica","normal"); doc.setFontSize(9.5); doc.setTextColor(110,122,140); doc.text(sub, M, y);
  if (kpis){ y += 8; const kw = (W-2*M-(kpis.length-1)*6)/kpis.length; kpis.forEach(([l,v],i) => { const x = M + i*(kw+6); doc.setDrawColor(226,232,242); doc.setFillColor(244,247,252); doc.roundedRect(x, y, kw, 16, 2, 2, "FD"); doc.setFont("helvetica","normal"); doc.setFontSize(8); doc.setTextColor(110,122,140); doc.text(l, x+4, y+6); doc.setFont("helvetica","bold"); doc.setFontSize(12.5); doc.setTextColor(13,27,51); doc.text(String(v), x+4, y+13); }); doc.setFont("helvetica","normal"); y += 22; } else y += 8;
  const tw = W-2*M, wts = head.map((h,i) => i === 0 ? 2 : 1), sw = wts.reduce((a,b)=>a+b,0), cw = wts.map(w => w/sw*tw);
  const dh = () => { doc.setFillColor(29,95,224); doc.rect(M, y, tw, 8, "F"); doc.setTextColor(255,255,255); doc.setFontSize(8.5); doc.setFont("helvetica","bold"); let x = M; head.forEach((h,i) => { doc.text(String(h), i===0 ? x+2 : x+cw[i]-2, y+5.4, {align:i===0?"left":"right"}); x += cw[i]; }); y += 8; doc.setFont("helvetica","normal"); };
  dh(); body.forEach((r, ri) => { if (y > 192){ doc.addPage(); y = 16; dh(); } if (ri % 2){ doc.setFillColor(244,247,252); doc.rect(M, y, tw, 7, "F"); } doc.setTextColor(13,27,51); doc.setFontSize(8.5); let x = M; r.forEach((v,i) => { doc.text(doc.splitTextToSize(String(v ?? ""), cw[i]-4)[0] || "", i===0 ? x+2 : x+cw[i]-2, y+4.8, {align:i===0?"left":"right"}); x += cw[i]; }); y += 7; });
  if (!body.length){ doc.setTextColor(110,122,140); doc.text("Nenhum registro no período.", M, y+6); }
  const n = doc.getNumberOfPages(); for (let i = 1; i <= n; i++){ doc.setPage(i); doc.setFontSize(8); doc.setTextColor(140,150,165); doc.text(empNome() + " · Sistema desenvolvido por LUOT Tecnologia.", M, 203); doc.text(i + " / " + n, W-M, 203, {align:"right"}); }
  await salvar(nome + ".pdf", doc.output("arraybuffer"));
}
function exportar(tipo){
  const per = perLabel(), tag = dayKey(now());
  if (ui.relTab === "ped"){ const rows = relP();
    if (tipo === "pdf"){ const [i, f] = rangeRel(), en = entregas(i, f); return pdf("relatorio-pedidos-"+tag, "Relatório por pedido", "Período: " + per, ["Pedido · cliente","Peças","Sacolas","Tempo total","Min/peça","Pausas","Andamento","Entrega","Situação"], rows.map(p => [`#${p.numero} · ${p.cliente}`, p.pecas, `${p.conc}/${p.sacs}`, hmin(p.prod), dec(p.minPeca), hmin(p.pausa), p.prog+"%", dBR(p.entrega), p.sit[1]]),
      [["Entregues no período", fmtN(en.entregues)],["Entregas no prazo", en.entregues ? Math.round(en.pct) + "%" : "—"],["Atrasados em aberto", fmtN(en.abertosAtras)],["Próximos 7 dias", fmtN(en.prox)]]); }
    const en = (() => { const [i, f] = rangeRel(); return entregas(i, f); })();
    return xlsx("relatorio-pedidos-"+tag, [["Por pedido", [["Relatório por pedido — " + per], ["Entregues no período", en.entregues, "No prazo", en.noPrazo, "% no prazo", en.entregues ? Math.round(en.pct) : "", "Atrasados em aberto", en.abertosAtras], [], ["Pedido","Cliente","Produto","Peças","Sacolas concluídas","Sacolas","Horas produtivas","Min por peça","Pausas (min)","Andamento (%)","Entrega","Situação"], ...rows.map(p => [p.numero, p.cliente, p.produto, p.pecas, p.conc, p.sacs, +(p.prod/3600000).toFixed(2), +p.minPeca.toFixed(1), Math.round(p.pausa/60000), p.prog, dBRy(p.entrega), p.sit[1]])], [8,22,20,8,10,8,14,12,12,12,12,14]],
      ["Tempo por etapa", [["Tempo médio por etapa — " + per], [], ["Tipo","Etapa","Atividades","Peças","Min por peça","Min por pacote","Costureiras"], ...(() => { const [i, f] = rangeRel(); return relEtapas(i, f).map(o => [TIPO_NOME[o.tipo] || o.tipo, o.etapa, o.n, o.pecas, +o.minPeca.toFixed(2), +(o.minPeca * (S.config.pecasPacote||8)).toFixed(1), o.nCost]); })()], [12,28,10,10,12,14,12]]]); }
  const rf = relF(), ini = rf.ini, fim = rf.fim, rows = ui.relCost ? rf.rows.filter(x => x.c === ui.relCost) : rf.rows, tot = rows.reduce((a,r) => ({n:a.n + r.n, h:a.h + r.prod, c:a.c + r.msConc}), {n:0, h:0, c:0});
  const ftx = relFiltroTxt(), pe = relPorEtapa(ini, fim), mMin = ms => +(ms / 60000).toFixed(1);
  if (tipo === "pdf") return pdf("relatorio-funcionarias-"+tag, "Relatório de produção por funcionária", "Período: " + per + (ftx ? " · " + ftx : ""), ["Funcionária","Etapas concluídas","Tempo trabalhado","Tempo médio por etapa","Comparado à média","Pausas"], rows.map(r => [r.nome, r.n, hmin(r.prod), r.n ? minTxt(r.msConc / r.n) : "—", compTxt(r.comp) || "—", hmin(r.pausa)]), [["Etapas concluídas", fmtN(tot.n)],["Tempo trabalhado", hmin(tot.h)],["Tempo médio por etapa", tot.n ? minTxt(tot.c / tot.n) : "—"]]);
  const det = [["Sacola","Etapa","Pedido","Cliente","Funcionária","Status","Início","Fim","Tempo (min)","Pausas (min)"]];
  relAtvs(ini, fim).filter(a => !ui.relCost || a.costureira === ui.relCost).sort((a,b) => a.inicio - b.inicio).forEach(a => det.push([a.codigo, a.etapa, pedOf(a).numero, cliOfSac(a), cName(a.costureira), (ATV_ST[a.status]||["",a.status])[1], new Date(a.inicio).toLocaleString("pt-BR"), a.fim ? new Date(a.fim).toLocaleString("pt-BR") : "", Math.round(prodMs(a)/60000), Math.round(pausaTot(a)/60000)]));
  return xlsx("relatorio-funcionarias-"+tag, [["Por funcionária", [["Relatório por funcionária — " + per + (ftx ? " · " + ftx : "")], [], ["Funcionária","Etapas concluídas","Horas trabalhadas","Tempo médio por etapa (min)","Comparado à média geral","Pausas (min)"], ...rows.map(r => [r.nome, r.n, +(r.prod/3600000).toFixed(2), r.n ? mMin(r.msConc / r.n) : "", compTxt(r.comp), Math.round(r.pausa/60000)]), [], ["Total", tot.n, +(tot.h/3600000).toFixed(2), tot.n ? mMin(tot.c / tot.n) : ""]], [24,16,16,22,22,12]],
    ["Tempo por etapa", [["Tempo por etapa — " + per + (ftx ? " · " + ftx : "")], [], ["Tipo","Etapa","Concluídas","Horas","Tempo médio (min)", ...(ui.relCost ? ["Média geral (min)"] : []), "Costureiras"], ...pe.map(o => [TIPO_NOME[o.tipo] || o.tipo, o.etapa, o.n, +(o.prod/3600000).toFixed(2), mMin(o.med), ...(ui.relCost ? [mMin(o.geral)] : []), o.nCost])], [12,28,12,10,16,16,12]],
    ["Etapas", det, [10,20,8,20,20,14,20,20,12,12]]]);
}

/* ================= eventos ================= */
function bindRowsIn(scope){
  scope.querySelectorAll("[data-sac]").forEach(el => el.addEventListener("click", e => { e.preventDefault(); e.stopPropagation(); ui.q = ""; modalSacola(el.dataset.sac); }));
  scope.querySelectorAll("[data-ped]").forEach(el => el.addEventListener("click", e => { e.preventDefault(); e.stopPropagation(); ui.q = ""; ui.alerts = false; modalPedido(el.dataset.ped); }));
}
function bindMain(){
  const q = $("#q"); if (q){ q.addEventListener("input", () => { ui.q = q.value; render(); }); q.addEventListener("keydown", e => { if (e.key === "Escape"){ ui.q = ""; render(); } }); }
  ["#bell","#bell-m"].forEach(s => { const b = $(s); if (b) b.addEventListener("click", e => { e.stopPropagation(); ui.alerts = !ui.alerts; render(); }); });
  const mm = $("#mmenu"); if (mm) mm.addEventListener("click", menuSheet);
  const sa = $("#sair-adm"); if (sa) sa.addEventListener("click", sair);
  const sn = $("#senha-adm"); if (sn) sn.addEventListener("click", modalSenha);
  bindRowsIn(document);
  $$("[data-cli]").forEach(el => el.addEventListener("click", e => { e.preventDefault(); ui.q = ""; if (route() !== "clientes") location.hash = "clientes"; modalCliente(el.dataset.cli); }));
  $$("[data-insp]").forEach(el => el.addEventListener("click", () => { ui.qualSel = el.dataset.insp; ui.alerts = false; }));
  $$("[data-rc]").forEach(el => el.addEventListener("click", () => { ui.relSel = el.dataset.rc; ui.relTab = "func"; ui.q = ""; }));
  $$("[data-rsel]").forEach(el => el.addEventListener("click", () => { ui.relSel = el.dataset.rsel; render(); }));
  $$("[data-rt]").forEach(el => el.addEventListener("click", e => { e.preventDefault(); ui.relTab = el.dataset.rt; render(); }));
  $$("[data-est]").forEach(el => el.addEventListener("click", e => { e.preventDefault(); ui.estTab = el.dataset.est; render(); }));
  $$("[data-qsel]").forEach(el => el.addEventListener("click", () => { ui.qualSel = el.dataset.qsel; render(); }));
  $$("[data-sem]").forEach(b => b.addEventListener("click", () => { const v = +b.dataset.sem; ui.semana = v === 0 ? 0 : ui.semana + v; render(); }));
  const ch = (id, fn) => { const el = $(id); if (el) el.addEventListener("change", () => { fn(el.value); render(); }); };
  ch("#f-mes", v => ui.mes = v); ch("#f-sem", v => ui.semana = +v); ch("#f-movper", v => ui.movPer = v); ch("#f-insp", v => ui.qualSel = v); ch("#f-relcost", v => ui.relCost = v); ch("#f-relet", v => ui.relEt = v); ch("#f-relped", v => ui.relPed = v); ch("#f-finst", v => ui.finSt = v); ch("#f-sacper", v => { ui.sacPer = v; ui.sacLim = 20; }); ch("#f-sacst", v => { ui.sacStatus = v; ui.sacLim = 20; }); ch("#f-sacet", v => { ui.sacEt = v; ui.sacLim = 20; }); ch("#f-sacped", v => { ui.sacPed = v; ui.sacLim = 20; }); ch("#f-sacmod", v => { ui.sacMod = v; ui.sacLim = 20; }); ch("#f-saccor", v => { ui.sacCor = v; ui.sacLim = 20; });
  $$("[data-pdper]").forEach(b => b.addEventListener("click", () => { ui.pdPer = b.dataset.pdper; render(); }));
  $$("[data-pdxls]").forEach(b => b.addEventListener("click", () => { const pd = pecasPorDia(), meta = S.config.meta || 450;
    xlsx(`pecas-por-dia-${dayKey(now())}`, [["Peças por dia", [["Dia", "Peças prontas (acabamento)", "Peças costuradas (todas as etapas)", "Meta"], ...pd.dias.map(d => [dBR(d.k), d.prontas, d.todas, meta]), [], ["Total", pd.total, pd.dias.reduce((a, d) => a + d.todas, 0), ""]], [14, 26, 32, 8]]]); }));
  $$("[data-addpac]").forEach(b => b.addEventListener("click", e => { e.stopPropagation(); const [pid, g] = b.dataset.addpac.split("|"); modalAddPacote(pid, g); }));
  $$("[data-limpasac]").forEach(b => b.addEventListener("click", () => { Object.assign(ui, {sacPed:"", sacMod:"", sacCor:"", sacStatus:"", sacEt:"", sacBusca:"", sacLim:20}); render(); }));
  $$("[data-rensac]").forEach(b => b.addEventListener("click", e => { e.stopPropagation(); const [pid, g] = b.dataset.rensac.split("|"); renomearSacola(pid, g); })); ch("#f-movtipo", v => ui.movTipo = v); ch("#f-relper", v => ui.relPer = v);
  const sq = $("#f-sacq"); if (sq) sq.addEventListener("input", () => { ui.sacBusca = sq.value; render(); });
  $$("[data-qi]").forEach(sel => sel.addEventListener("change", () => { const ins = S.inspecoes[ui.qualSel], itens = ins.itens.map((it,i) => i === +sel.dataset.qi ? Object.assign({}, it, {status:sel.value}) : it); const rep = itens.find(i => i.status === "reprovado"); patch("inspecoes", ui.qualSel, {itens, resultado:resultadoDe(itens), motivo: rep ? (rep.obs || rep.item) : ""}); }));
  const qf = $("#q-foto"); if (qf) qf.addEventListener("change", async () => { const f = qf.files[0]; if (!f) return; try { const url = await fotoParaDataURL(f); const ins = S.inspecoes[ui.qualSel]; patch("inspecoes", ui.qualSel, {fotos:(ins.fotos||[]).concat(url).slice(0,4)}); } catch(e){ toast("Não consegui ler essa foto."); } });
  $$("[data-maissac]").forEach(b => b.addEventListener("click", () => { ui.sacLim += 30; render(); }));
  $$("[data-retok]").forEach(b => b.addEventListener("click", () => { const i = S.inspecoes[b.dataset.retok]; const itens = i.itens.map(it => it.status === "aprovado" ? it : Object.assign({}, it, {status:"aprovado", obs:(it.obs ? it.obs + " · " : "") + "corrigido no retrabalho"})); patch("inspecoes", b.dataset.retok, {itens, resultado:"aprovada", retrabalhoEm:now()}); toast("Retrabalho concluído e sacola aprovada."); }));
  $$("[data-pagar]").forEach(b => b.addEventListener("click", () => patch("lancamentos", b.dataset.pagar, {pago:true, pagoEm:now()})));
  $$("[data-dellanc]").forEach(b => b.addEventListener("click", () => confirmar("Excluir lançamento?", "O lançamento será apagado.", "Excluir", () => del("lancamentos", b.dataset.dellanc), true)));
  $$("[data-ctab]").forEach(b => b.addEventListener("click", () => { ui.concTab = b.dataset.ctab; render(); }));
  $$("[data-conc]").forEach(b => b.addEventListener("click", () => { const sel = document.querySelector(`[data-sugsel="${b.dataset.conc}"]`); if (sel) conciliar(b.dataset.conc, sel.value).then(() => toast("Conciliado.")); }));
  $$("[data-criarlanc]").forEach(b => b.addEventListener("click", async () => { const x = S.extrato[b.dataset.criarlanc], id = uid(); await put("lancamentos", id, {tipo: x.valor < 0 ? "pagar" : "receber", descricao:x.descricao, parte:"", categoria:"Outros", valor:Math.abs(x.valor), vencimento:x.data, pago:true, pagoEm:new Date(x.data + "T12:00:00").getTime(), criado:now()}); await patch("extrato", x.id, {lancId:id}); toast("Lançamento criado e conciliado."); }));
  const fx = $("#f-extrato"); if (fx) fx.addEventListener("change", async () => { const f = fx.files[0]; if (!f) return; const txt = await f.text(); const ls = lerExtrato(txt); if (!ls.length){ toast("Não encontrei lançamentos nesse arquivo. Use o OFX ou CSV do banco."); return; }
    const ex = list("extrato"); let n = 0; for (const x of ls){ if (ex.some(e => e.data === x.data && Math.abs(e.valor - x.valor) < 0.01 && e.descricao === x.descricao)) continue; await put("extrato", uid(), Object.assign({lancId:null}, x)); n++; } ui.concTab = "conc"; render(); toast(`${n} ${plural(n,"lançamento importado","lançamentos importados")} do extrato.`); });
  $$("[data-delinsp]").forEach(b => b.addEventListener("click", () => confirmar("Excluir inspeção?", "A inspeção e as fotos dela serão apagadas.", "Excluir", () => del("inspecoes", b.dataset.delinsp), true)));
  $$("[data-deloc]").forEach(b => b.addEventListener("click", () => confirmar("Excluir ocorrência?", "Ela some do relatório.", "Excluir", () => del("ocorrencias", b.dataset.deloc), true)));
  $$("[data-edoc]").forEach(b => b.addEventListener("click", () => modalOcorrencia(null, b.dataset.edoc)));
  const occ = $("#f-occ"); if (occ) occ.addEventListener("change", () => { ui.ocCost = occ.value || null; render(); });
  const oct = $("#f-oct"); if (oct) oct.addEventListener("change", () => { ui.ocTipo = oct.value || null; render(); });
  $$("[data-oclimpa]").forEach(b => b.addEventListener("click", () => { ui.ocCost = ui.ocTipo = null; render(); }));
  $$("[data-resoc]").forEach(b => b.addEventListener("click", () => { patch("ocorrencias", b.dataset.resoc, {resolvidaEm:now()}); toast("Aviso marcado como resolvido. A costureira vê no app."); }));
  bindLiberados(); bindSemanas(); bindPagamento(); bindProdutos();
  const fr = $("#f-restaura"); if (fr) fr.addEventListener("change", () => { const f = fr.files[0]; if (f) restaurar(f); fr.value = ""; });
  const ajudaCfg = () => { const m = +($("#cf-meta") || {}).value || 0, d = +($("#cf-dias") || {}).value || 5, ps = +($("#cf-ps") || {}).value || 0, pp = +($("#cf-pp") || {}).value || 8;
    if ($("#cf-meta-h")) $("#cf-meta-h").textContent = m ? `Por semana: ${fmtN(m*d)} peças · por mês: cerca de ${fmtN(m*d*4.3)} peças. Aparece no Início e no painel da TV.` : "";
    if ($("#cf-div-h")) $("#cf-div-h").textContent = ps ? `Cada sacola de ${ps} peças vira pacotes de ${dividirPacotes(ps, pp).join(", ")} peças. É o padrão dos pedidos novos: no Novo pedido dá para mudar em cada peça.` : ""; };
  ["#cf-meta","#cf-dias","#cf-ps","#cf-pp"].forEach(id => { const el = $(id); if (el) el.addEventListener("input", ajudaCfg); }); ajudaCfg();
  const aq = $("#f-audq"); if (aq) aq.addEventListener("input", () => { ui.audQ = aq.value; render(); const n = $("#f-audq"); if (n){ n.focus(); n.setSelectionRange(n.value.length, n.value.length); } });
  ch("#f-audu", v => ui.audU = v); ch("#f-auda", v => ui.audA = v);
  $$("[data-audmais]").forEach(b => b.addEventListener("click", () => { ui.audLim = (ui.audLim || 100) + 200; render(); }));
  const som = $("#cf-som"); if (som) som.addEventListener("change", () => put("config", "geral", Object.assign({}, S.config, {avisoSom:som.checked})));
  $$("[data-etq]").forEach(b => b.addEventListener("click", e => { e.stopPropagation(); const [pid, g] = b.dataset.etq.split("|"); etiquetas(list("sacolas").filter(s => s.pedidoId === pid && (s.grupo || s.codigo) === g && s.status !== "concluida").sort((a,b) => (a.pacote||0) - (b.pacote||0)), "Etiquetas da sacola " + g); }));
  $$("[data-passos]").forEach(b => b.addEventListener("click", () => put("config", "geral", Object.assign({}, S.config, {passosOk:true}))));
  $$("[data-orc]").forEach(el => el.addEventListener("click", e => { e.preventDefault(); modalOrcVer(el.dataset.orc); }));
  $$("[data-orcf]").forEach(el => el.addEventListener("click", () => { ui.orcF = el.dataset.orcf; render(); }));
  const fe = $("#f-emp"); if (fe) fe.addEventListener("submit", e => { e.preventDefault(); const v = id => $(id).value.trim();
    put("config", "geral", Object.assign({}, S.config, {empresa:{nome:v("#em-n"), doc:v("#em-d"), telefone:v("#em-t"), email:v("#em-e"), cidade:v("#em-c")}, orcValidade:+v("#em-val") || 15, orcPrazo:+v("#em-pz") || 20, orcCondicoes:v("#em-cond")})); toast("Dados da empresa salvos. Eles aparecem no PDF do orçamento."); });
  $$("[data-renc]").forEach(b => b.addEventListener("click", () => modalRenomear(b.dataset.renc)));
  $$("[data-pl]").forEach(b => b.addEventListener("click", () => { if (b.dataset.pl === "copiar-painel"){ const t = linkProducao().replace("/producao?", "/painel?"); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast("Link do painel copiado."), () => toast(t)); }
    else if (b.dataset.pl === "copiar"){ const i = $("#pl-url"); (navigator.clipboard ? navigator.clipboard.writeText(i.value) : Promise.reject()).then(() => toast("Link copiado."), () => { i.select(); toast("Selecione e copie o link."); }); }
    else if (PROD_TOKEN) confirmar("Gerar link novo?", "O link atual para de funcionar. Você vai precisar abrir o link novo nos celulares e tablets da produção.", "Gerar link novo", novoTokenProducao, true); else novoTokenProducao(); }));
  desenharQR();
  const fet = $("#f-et"); if (fet) fet.addEventListener("submit", e => { e.preventDefault(); const et = {};
    for (const t of TIPOS){ const ls = $(`[data-et="${t}"]`).value.split("\n").map(x => x.trim()).filter(Boolean).slice(0,12); if (!ls.length){ toast(`Escreva pelo menos uma etapa para ${TIPO_NOME[t]}.`); return; } et[t] = fin(ls); }
    put("config", "geral", Object.assign({}, S.config, {etapasTipo:et})); toast("Etapas salvas. Valem para os próximos pedidos."); });
  const lerDiv = () => { const m = $("#dv-m").value, v = $("#dv-v").value; if (m === "lista"){ const l = v.split(/[^0-9]+/).map(x => +x).filter(x => x > 0); return l.length ? {modo:"lista", lista:l} : null; }
    const n = parseInt(v, 10); return n > 0 ? (m === "qtd" ? {modo:"qtd", nPacotes:n} : {modo:"auto", porPacote:n}) : null; };
  const fdv = $("#f-div"); if (fdv){ const prev = () => { const m = $("#dv-m").value; $("#dv-vl").textContent = m === "lista" ? "Quantidades de cada pacote, separadas por vírgula" : m === "qtd" ? "Quantos pacotes por sacola" : "Peças em cada pacote";
      $("#dv-v").placeholder = m === "lista" ? "12, 10, 15" : m === "qtd" ? "5" : "8"; const d = lerDiv(), ps = S.config.pecasSacola || 49; $("#dv-prev").textContent = d ? `Exemplo com uma sacola de ${ps} peças: ${pacotesDe(ps, d).join(" + ")}` : ""; };
    $("#dv-m").addEventListener("change", prev); $("#dv-v").addEventListener("input", prev); prev();
    fdv.addEventListener("submit", e => { e.preventDefault(); const d = lerDiv(), nome = $("#dv-n").value.trim(); if (!d || !nome){ toast("Preencha o nome e as quantidades."); return; }
      put("config", "geral", Object.assign({}, S.config, {divisoes:(S.config.divisoes || []).concat(Object.assign({id:uid(), nome}, d))})); toast(`Divisão "${nome}" criada. Ela já aparece no Novo pedido.`); }); }
  $$("[data-divpad]").forEach(r => r.addEventListener("change", () => { put("config", "geral", Object.assign({}, S.config, {divisaoPadrao:r.value})); toast("Divisão padrão alterada."); }));
  $$("[data-divdel]").forEach(b => b.addEventListener("click", () => { const id = b.dataset.divdel; put("config", "geral", Object.assign({}, S.config, {divisoes:(S.config.divisoes || []).filter(d => d.id !== id), divisaoPadrao:S.config.divisaoPadrao === id ? "padrao" : S.config.divisaoPadrao,
    modelos:modelosCfg().map(m => m.divisao === id ? Object.assign({}, m, {divisao:null}) : m)})); toast("Divisão excluída."); }));
  $$("[data-moddiv]").forEach(sel => sel.addEventListener("change", () => { put("config", "geral", Object.assign({}, S.config, {modelos:modelosCfg().map(m => m.id === sel.dataset.moddiv ? Object.assign({}, m, {divisao:sel.value || null}) : m)})); toast("Divisão do modelo salva."); }));
  const fmod = $("#f-mod"); if (fmod) fmod.addEventListener("submit", async e => { e.preventDefault(); const nome = $("#md-nome").value.trim(); if (!nome) return; await guardarModelo(nome, $("#md-tipo").value, $("#md-ref").value.trim()); toast("Modelo adicionado."); });
  $$("[data-delmod]").forEach(b => b.addEventListener("click", () => put("config", "geral", Object.assign({}, S.config, {modelos: modelosCfg().filter(m => m.id !== b.dataset.delmod)}))));
  $$("[data-donac]").forEach(b => b.addEventListener("click", () => { const c = S.costureiras[b.dataset.donac]; patch("costureiras", b.dataset.donac, {dona:!c.dona}); toast(c.dona ? `${c.nome} não é mais marcada como dona.` : `${c.nome} marcada como dona: o app dela mostra o botão Abrir a gestão.`); }));
  $$("[data-togc]").forEach(b => b.addEventListener("click", () => { const id = b.dataset.togc, c = S.costureiras[id]; if (c.ativa !== false && estadoCost(id)[0] !== "aguardando"){ toast(first(id) + " está com uma atividade aberta. Peça para concluir, ou libere a atividade na sacola, antes de desativar."); return; } patch("costureiras", id, {ativa: c.ativa === false}); }));
  $$("[data-act]").forEach(b => b.addEventListener("click", () => { const a = b.dataset.act;
    if (a === "rel-limpar"){ ui.relEt = ""; ui.relPed = ""; render(); return; }
    if (a === "ativar-avisos") return ativarAvisos();
    if (a === "backup-json") return backupJson();
    if (a === "backup-xls") return backupXls();
    if (a === "testar-aviso"){ bip(); toast("Este é o som do aviso."); return; }
    if (a === "novo-orc") modalOrcEditar(null); else if (a === "novo-pedido") modalNovoPedido(); else if (a === "nova-sacola") modalNovaSacola(); else if (a === "nova-insp") modalInsp(); else if (a === "nova-oc") modalOcorrencia(); else if (a === "novo-cli") modalCliente(null);
    else if (a === "pdf" || a === "xls") exportar(a);
    else if (a === "nova-despesa") modalLanc("pagar"); else if (a === "novo-receb") modalLanc("receber");
    else if (a === "importar-extrato"){ ui.concTab = "extrato"; location.hash = "conciliacao"; setTimeout(() => { const f = $("#f-extrato"); if (f) f.click(); }, 120); }
    else if (a === "auto-conc"){ (async () => { let n = 0; for (const x of list("extrato").filter(x => !x.lancId)){ const sg = list("lancamentos").filter(l => !l.pago && Math.abs(l.valor - Math.abs(x.valor)) < 0.01 && (x.valor < 0 ? l.tipo === "pagar" : l.tipo === "receber") && Math.abs(diasAte(l.vencimento) - diasAte(x.data)) <= 7); if (sg.length === 1){ await conciliar(x.id, sg[0].id); n++; } } toast(`${n} ${plural(n,"lançamento conciliado","lançamentos conciliados")}.`); })(); }
    else if (a === "exemplo") confirmar("Carregar dados de exemplo?", "Entram clientes, pedidos, sacolas com atividades, 9 costureiras, orçamentos e inspeções fictícios para apresentar o sistema. Você pode apagar tudo depois em Configurações.", "Carregar", carregarExemplo);
    else if (a === "apagar") confirmar("Apagar todos os dados?", "Clientes, pedidos, sacolas, costureiras, orçamentos, inspeções e ocorrências serão apagados para todos. Não dá para desfazer.", "Apagar tudo", apagarTudo, true); }));
  const fnc = $("#f-nc"); if (fnc) fnc.addEventListener("submit", e => { e.preventDefault(); const n = $("#nc-n").value.trim(); if (!n) return;
    if (costList().some(c => c.nome.toLowerCase() === n.toLowerCase())){ toast("Já existe uma costureira com esse nome. Use o sobrenome para diferenciar."); return; }
    put("costureiras", uid(), {nome:n, ativa:true}); toast(`${n} adicionada. Ela já aparece no app da produção.`); });
  const salvarPZ = fn => { const l = PZ().map(p => Object.assign({}, p)); fn(l); return put("config", "geral", Object.assign({}, S.config, {pausasFab: l.filter(p => p.de && p.ate)})).then(() => toast("Pausas salvas. Valem a partir de agora para o tempo das etapas e o app.")); };
  $$("[data-pzadd]").forEach(b => b.addEventListener("click", () => salvarPZ(l => l.push({nome:l.length ? "Café" : "Almoço", de:l.length ? "15:00" : "12:00", ate:l.length ? "15:15" : "13:30"}))));
  $$("[data-pzx]").forEach(b => b.addEventListener("click", () => salvarPZ(l => l.splice(+b.dataset.pzx, 1))));
  $$("[data-pzn],[data-pzd],[data-pza]").forEach(i => i.addEventListener("change", () => setTimeout(() => { const k = i.dataset.pzn != null ? ["nome", i.dataset.pzn] : i.dataset.pzd != null ? ["de", i.dataset.pzd] : ["ate", i.dataset.pza];
    if (k[0] !== "nome" && !i.value) return; salvarPZ(l => { l[+k[1]][k[0]] = i.value.trim(); }); }, 0)));
  const fm = $("#f-meta"); if (fm) fm.addEventListener("submit", e => { e.preventDefault(); put("config", "geral", Object.assign({}, S.config, {meta:+$("#cf-meta").value || 450, metaCostureira:null, pecasSacola:+$("#cf-ps").value || 49, pecasPacote:+$("#cf-pp").value || 8, diasSemana:+$("#cf-dias").value || 5, horasDia:+$("#cf-horas").value || 8})).then(async () => { const r = await sincronizarGrades({padrao:true}); toast(r.ped ? `Configurações salvas. Padrão aplicado em ${r.ped} ${plural(r.ped, "pedido em aberto", "pedidos em aberto")} (${r.sacs} ${plural(r.sacs, "sacola ajustada", "sacolas ajustadas")}). Reimprima as etiquetas.` : "Configurações salvas."); }); });
}
document.addEventListener("click", e => { if (ui.alerts && !e.target.closest(".bell") && !e.target.closest(".alerts")){ ui.alerts = false; render(); } });

/* ================= relógio ================= */
let lastMin = new Date().getMinutes();
setInterval(() => {
  const c = $("[data-clock]"); if (c) c.textContent = new Date().toLocaleTimeString("pt-BR");
  const m = new Date().getMinutes();
  if (m !== lastMin){ lastMin = m; const a = document.activeElement; if (!$("#modal").innerHTML && !(a && ["INPUT","SELECT","TEXTAREA"].includes(a.tagName))) render(); }
}, 1000);
let toastT;
function toast(m){ const t = $("#toast"); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 3600); }

boot();
})();
