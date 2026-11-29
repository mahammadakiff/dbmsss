const fmtEur = (v) => v == null ? "—" : Number(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtInt = (v) => v == null ? "—" : Number(v).toLocaleString("en-US");

let currentPos = "ALL";
let currentComp = "ALL";

function showToast(msg, isError = false) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.className = `toast ${isError ? "err" : "ok"}`;
  setTimeout(() => el.classList.add("hidden"), 5000);
}

async function api(url, opts = {}) {
  const res = await fetch(url, opts);
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || "Request failed");
  return data;
}

// Tab switching
document.getElementById("navTabs").addEventListener("click", (e) => {
  if (!e.target.matches(".tab")) return;
  document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
  document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
  e.target.classList.add("active");
  document.getElementById(`tab-${e.target.dataset.tab}`).classList.add("active");
});

async function loadHealth() {
  const h = await api("/api/health");
  const badge = document.getElementById("dbBadge");
  if (h.db_mode === "postgresql") {
    badge.textContent = "PostgreSQL Live";
    badge.className = "badge badge-pg";
  } else {
    badge.textContent = "Demo Mode (SQLite) — Set DATABASE_URL for PostgreSQL";
    badge.className = "badge badge-demo";
  }
  const c = h.counts;
  document.getElementById("kpiGrid").innerHTML = `
    <div class="kpi"><div class="kpi-label">Club Members</div><div class="kpi-value">${c.members}</div></div>
    <div class="kpi"><div class="kpi-label">First-Team Players</div><div class="kpi-value">${c.players}</div></div>
    <div class="kpi garnet"><div class="kpi-label">Matches Logged</div><div class="kpi-value">${c.matches}</div></div>
    <div class="kpi garnet"><div class="kpi-label">Goals Scored</div><div class="kpi-value">${c.goals_scored}</div></div>
    <div class="kpi"><div class="kpi-label">Appearances</div><div class="kpi-value">${c.appearances}</div></div>
    <div class="kpi garnet"><div class="kpi-label">Audit Events</div><div class="kpi-value">${c.audit_events}</div></div>
  `;
}

async function loadAnalytics() {
  const data = await api("/api/analytics/leaderboard");
  document.getElementById("leaderboardBody").innerHTML = data.scorers.map((s) => `
    <tr>
      <td><strong>#${s.goal_rank}</strong></td>
      <td>${s.full_name}</td>
      <td>${s.position_group}</td>
      <td><strong>${s.total_goals}</strong></td>
      <td>${s.total_assists}</td>
    </tr>
  `).join("");

  document.getElementById("compBody").innerHTML = data.competitions.map((c) => `
    <tr>
      <td><strong>${c.competition_name}</strong></td>
      <td>${c.matches}</td>
      <td>${c.goals_for} / ${c.goals_against}</td>
      <td>${fmtInt(c.avg_attendance)}</td>
      <td><span class="tag tag-w">${c.final_outcome}</span></td>
    </tr>
  `).join("");
}

async function loadSquad() {
  const search = document.getElementById("squadSearch").value;
  const rows = await api(`/api/players?position=${encodeURIComponent(currentPos)}&search=${encodeURIComponent(search)}`);
  document.getElementById("squadBody").innerHTML = rows.map((p) => `
    <tr>
      <td><strong>${p.shirt_number}</strong></td>
      <td>${p.full_name}${p.captaincy_rank ? ` <span class="pill">C${p.captaincy_rank}</span>` : ""}</td>
      <td>${p.position_group}</td>
      <td>${p.specific_position}</td>
      <td>${p.nationality}</td>
      <td>&euro;${fmtEur(p.weekly_wage_eur)}</td>
      <td>${p.matches}</td>
      <td><strong>${p.goals}</strong></td>
      <td>${p.assists}</td>
      <td>${p.avg_rating || "—"}</td>
    </tr>
  `).join("");

  // Populate fn_player_goals dropdown once
  const fnSel = document.getElementById("fnPlayerSelect");
  if (fnSel.options.length === 0 && currentPos === "ALL" && !search) {
    fnSel.innerHTML = rows.map((p) => `<option value="${p.member_id}" ${p.member_id === 22 ? "selected" : ""}>#${p.shirt_number} ${p.full_name} (ID ${p.member_id})</option>`).join("");
  }
}

async function loadMatches() {
  const rows = await api(`/api/matches?competition=${encodeURIComponent(currentComp)}`);
  document.getElementById("matchesBody").innerHTML = rows.map((m) => `
    <tr>
      <td>${m.match_date}</td>
      <td>${m.competition_name}</td>
      <td>${m.round_stage}</td>
      <td><strong>${m.opponent}</strong></td>
      <td>${m.venue_type}</td>
      <td><strong>${m.barca_goals} – ${m.opponent_goals}</strong></td>
      <td><span class="tag tag-${m.result.toLowerCase()}">${m.result}</span></td>
      <td>${fmtInt(m.attendance)}</td>
    </tr>
  `).join("");
}

async function loadContractsAndAudit() {
  const [cData, audit] = await Promise.all([api("/api/contracts"), api("/api/audit")]);
  document.getElementById("avgWagePill").textContent = `Avg Active Wage: €${fmtEur(cData.avg_active_wage)}`;

  document.getElementById("contractsBody").innerHTML = cData.contracts.map((c) => `
    <tr>
      <td>${c.contract_id}</td>
      <td><strong>${c.full_name}</strong> (ID ${c.member_id})</td>
      <td>${c.member_type}</td>
      <td>${c.start_date}</td>
      <td>${c.end_date}</td>
      <td><strong>&euro;${fmtEur(c.weekly_wage_eur)}</strong></td>
      <td>${c.release_clause_eur ? "€" + fmtEur(c.release_clause_eur) : "—"}</td>
      <td><span class="tag tag-${c.contract_status.toLowerCase()}">${c.contract_status}</span></td>
    </tr>
  `).join("");

  const activeMembers = cData.contracts.filter((c) => c.contract_status === "ACTIVE");
  const opts = activeMembers.map((c) => `<option value="${c.member_id}" ${c.member_id === 21 ? "selected" : ""}>${c.full_name} — €${fmtEur(c.weekly_wage_eur)} (ID ${c.member_id})</option>`).join("");
  document.getElementById("raiseMember").innerHTML = opts;
  document.getElementById("renewMember").innerHTML = activeMembers.map((c) => `<option value="${c.member_id}" ${c.member_id === 11 ? "selected" : ""}>${c.full_name} — €${fmtEur(c.weekly_wage_eur)} (ID ${c.member_id})</option>`).join("");

  document.getElementById("auditBody").innerHTML = audit.length === 0
    ? `<tr><td colspan="7" style="text-align:center;color:#64748B;">No audit events yet — trigger one above with <code>CALL sp_give_raise()</code>!</td></tr>`
    : audit.map((a) => `
      <tr>
        <td>#${a.audit_id}</td>
        <td><strong>${a.full_name || "Member " + a.member_id}</strong></td>
        <td><span class="pill pill-garnet">${a.operation_type}</span></td>
        <td>&euro;${fmtEur(a.old_weekly_wage_eur)}</td>
        <td><strong>&euro;${fmtEur(a.new_weekly_wage_eur)}</strong></td>
        <td>${a.changed_at}</td>
        <td><code>${a.changed_by}</code></td>
      </tr>
    `).join("");
}

async function loadStaff() {
  const rows = await api("/api/staff/hierarchy");
  document.getElementById("staffTree").innerHTML = rows.map((s) => `
    <div class="tree-node lvl-${s.level}">
      <div>
        <strong>${s.full_name}</strong> &mdash; ${s.role_title}
        <div style="font-size:12px;color:#5A6B80;">License: ${s.uefa_license}</div>
      </div>
      <span class="pill">Level ${s.level}</span>
    </div>
  `).join("");
}

async function loadMedical() {
  const rows = await api("/api/medical");
  document.getElementById("medicalBody").innerHTML = rows.map((m) => `
    <tr>
      <td><strong>${m.player_name}</strong></td>
      <td>${m.injury_type}</td>
      <td><span class="tag tag-${m.severity.toLowerCase()}">${m.severity}</span></td>
      <td>${m.diagnosis_date}</td>
      <td>${m.expected_return_date}</td>
      <td>${m.actual_return_date || "—"}</td>
      <td>${m.doctor_name} (${m.specialization})</td>
      <td><span class="tag tag-${m.recovery_status.toLowerCase()}">${m.recovery_status}</span></td>
    </tr>
  `).join("");
}

// Event bindings
document.getElementById("posFilters").addEventListener("click", (e) => {
  if (!e.target.matches(".chip")) return;
  document.querySelectorAll("#posFilters .chip").forEach((c) => c.classList.remove("active"));
  e.target.classList.add("active");
  currentPos = e.target.dataset.pos;
  loadSquad();
});
document.getElementById("squadSearch").addEventListener("input", loadSquad);

document.getElementById("compFilters").addEventListener("click", (e) => {
  if (!e.target.matches(".chip")) return;
  document.querySelectorAll("#compFilters .chip").forEach((c) => c.classList.remove("active"));
  e.target.classList.add("active");
  currentComp = e.target.dataset.comp;
  loadMatches();
});

document.getElementById("fnRunBtn").addEventListener("click", async () => {
  const pid = document.getElementById("fnPlayerSelect").value;
  const res = await api(`/api/players/${pid}/goals`);
  document.getElementById("fnResult").textContent = `SELECT fn_player_goals(${res.player_id}) -> ${res.full_name}: ${res.total_goals} goals`;
});

document.getElementById("raiseForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    const member_id = Number(document.getElementById("raiseMember").value);
    const pct = Number(document.getElementById("raisePct").value);
    const res = await api("/api/contracts/raise", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ member_id, pct }),
    });
    showToast(`${res.updated.full_name} new wage: €${fmtEur(res.updated.weekly_wage_eur)} — ${res.message}`);
    await Promise.all([loadHealth(), loadContractsAndAudit(), loadSquad()]);
  } catch (err) {
    showToast(err.message, true);
  }
});

document.getElementById("renewForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    const member_id = Number(document.getElementById("renewMember").value);
    const new_weekly_wage_eur = Number(document.getElementById("renewWage").value);
    const end_date = document.getElementById("renewEnd").value;
    const res = await api("/api/contracts/renew", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ member_id, new_weekly_wage_eur, end_date }),
    });
    showToast(res.message);
    await Promise.all([loadHealth(), loadContractsAndAudit(), loadSquad()]);
  } catch (err) {
    showToast(err.message, true);
  }
});

// Boot
Promise.all([loadHealth(), loadAnalytics(), loadSquad(), loadMatches(), loadContractsAndAudit(), loadStaff(), loadMedical()])
  .catch((err) => showToast(err.message, true));
