const API = import.meta.env.VITE_API_URL || 'https://grid-backend-4.onrender.com';
const TOKEN = () => localStorage.getItem('gg_token');

// Auth guard
if (!TOKEN()) { window.location.href = 'index.html'; }
const user = JSON.parse(localStorage.getItem('gg_user') || '{}');
if (user.name)   document.getElementById('userName').textContent   = user.name;
if (user.role)   document.getElementById('userRole').textContent   = user.role;
if (user.avatar) document.getElementById('userAvatar').textContent = user.avatar;

// ── helpers ──────────────────────────────────────────────────────────────────
async function api(path) {
  const r = await fetch(`${API}${path}`, {
    headers: { Authorization: `Bearer ${TOKEN()}` }
  });
  if (r.status === 401) { logout(); return null; }
  return r.json();
}

function logout() {
  if (confirm('Are you sure you want to sign out of GreenGrid AI?')) {
    localStorage.clear();
    window.location.href = 'login.html';
  }
}

// ── clock ────────────────────────────────────────────────────────────────────
function updateClock() {
  document.getElementById('clock').textContent =
    new Date().toLocaleTimeString('en-IN', { hour12: false });
}
setInterval(updateClock, 1000);
updateClock();

function showToast(msg, type = 'info') {
  const container = document.getElementById('toast-container');
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  const icon = type === 'success' ? '✅' : type === 'error' ? '❌' : 'ℹ️';
  t.innerHTML = `<span>${icon}</span> <span>${msg}</span>`;
  container.appendChild(t);
  setTimeout(() => {
    t.style.opacity = '0';
    t.style.transform = 'translateY(-10px)';
    t.style.transition = 'all 0.4s ease';
    setTimeout(() => t.remove(), 400);
  }, 4000);
}

// ── navigation ───────────────────────────────────────────────────────────────
const pageMeta = {
  dashboard:       { title: '⚡ Energy Flow Dashboard',      sub: 'Real-time renewable energy monitoring' },
  analytics:       { title: '📈 Generation Analytics',       sub: 'Historical energy production & consumption' },
  forecast:        { title: '🔮 AI Forecast',                sub: '48-hour solar, wind & demand predictions' },
  recommendations: { title: '⭐ Smart Recommendations',       sub: 'AI-generated optimization actions' },
  carbon:          { title: '🌱 Carbon Savings Tracker',     sub: 'CO₂ emissions avoided & sustainability metrics' },
  alerts:          { title: '🚨 Alerts & Notifications',     sub: 'System alerts, warnings & status updates' },
  settings:        { title: '⚙️ System Settings',            sub: 'Configure thresholds, priorities & integrations' },
};

let currentSection = 'dashboard';
function navigate(section) {
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.getElementById('section-' + section).classList.add('active');
  document.querySelector(`[data-section="${section}"]`).classList.add('active');
  const m = pageMeta[section] || {};
  document.getElementById('pageTitle').textContent = m.title || section;
  document.getElementById('pageSub').textContent   = m.sub || '';
  currentSection = section;
  // Load section data
  if (section === 'analytics')       loadAnalytics();
  if (section === 'forecast')        loadForecast();
  if (section === 'recommendations') loadRecommendations();
  if (section === 'carbon')          loadCarbon();
  if (section === 'alerts')          loadAlerts();
}

// ── Chart.js defaults ─────────────────────────────────────────────────────────
Chart.defaults.color = '#94a3b8';
Chart.defaults.borderColor = 'rgba(255,255,255,0.06)';
Chart.defaults.font.family = 'Inter';
Chart.defaults.font.size = 11;

function makeGrad(ctx, color1, color2) {
  const g = ctx.createLinearGradient(0, 0, 0, ctx.canvas.height);
  g.addColorStop(0, color1);
  g.addColorStop(1, color2);
  return g;
}

// ═══════════════════════════════════════════════════
//  DASHBOARD — Live Chart + KPIs + Flow
// ═══════════════════════════════════════════════════
let liveChart, liveData = { labels: [], solar: [], wind: [], load: [], grid: [] };
const LIVE_MAX = 48; // last 48 data points (15-min = 12h visible)

function initLiveChart() {
  const ctx = document.getElementById('liveChart').getContext('2d');
  liveChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: liveData.labels,
      datasets: [
        { label: 'Solar kW', data: liveData.solar, borderColor: '#f59e0b', backgroundColor: 'rgba(245,158,11,0.1)', borderWidth: 2, fill: true, tension: 0.4, pointRadius: 0 },
        { label: 'Wind kW',  data: liveData.wind,  borderColor: '#60a5fa', backgroundColor: 'rgba(96,165,250,0.1)',  borderWidth: 2, fill: true, tension: 0.4, pointRadius: 0 },
        { label: 'Load kW',  data: liveData.load,  borderColor: '#00d4aa', backgroundColor: 'rgba(0,212,170,0.06)',  borderWidth: 2, fill: false, tension: 0.4, pointRadius: 0, borderDash:[5,3] },
        { label: 'Grid kW',  data: liveData.grid,  borderColor: '#a78bfa', backgroundColor: 'rgba(167,139,250,0.08)', borderWidth: 1.5, fill: true, tension: 0.4, pointRadius: 0, borderDash:[3,3] },
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false,
      interaction: { intersect: false, mode: 'index' },
      plugins: { legend: { position: 'top', align: 'end', labels: { boxWidth: 12, padding: 16 } }, tooltip: { backgroundColor: 'rgba(13,20,37,0.95)', borderColor: 'rgba(255,255,255,0.1)', borderWidth: 1, padding: 10, callbacks: { label: ctx => ` ${ctx.dataset.label}: ${ctx.parsed.y.toFixed(1)} kW` } } },
      scales: {
        x: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { maxRotation: 0, maxTicksLimit: 10 } },
        y: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { callback: v => v + ' kW' } }
      }
    }
  });
}

async function loadHistory() {
  const data = await api('/api/energy/history?range=24h');
  if (!data) return;
  // Take every 6th point for display (hourly from 15-min data)
  const step = data.slice(-LIVE_MAX);
  liveData.labels = step.map(d => new Date(d.timestamp).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false }));
  liveData.solar  = step.map(d => d.solar_kw);
  liveData.wind   = step.map(d => d.wind_kw);
  liveData.load   = step.map(d => d.load_kw);
  liveData.grid   = step.map(d => d.grid_kw);
  if (!liveChart) initLiveChart();
  else liveChart.update('none');
}

async function loadRealtime() {
  const d = await api('/api/energy/realtime');
  if (!d) return;

  // KPI cards
  document.getElementById('kpi-solar').innerHTML   = `${d.solar_kw.toFixed(1)}<span class="kpi-unit">kW</span>`;
  document.getElementById('kpi-wind').innerHTML    = `${d.wind_kw.toFixed(1)}<span class="kpi-unit">kW</span>`;
  document.getElementById('kpi-battery').innerHTML = `${d.battery_soc.toFixed(0)}<span class="kpi-unit">%</span>`;
  document.getElementById('kpi-grid').innerHTML    = `${Math.abs(d.grid_kw).toFixed(1)}<span class="kpi-unit">kW</span>`;

  const gridLabel = d.grid_kw > 0 ? '🔴 Importing from grid' : d.grid_kw < -1 ? '🟢 Exporting to grid' : '✅ Grid neutral';
  document.getElementById('kpi-solar-sub').innerHTML  = `<span class="trend-up">▲ ${(d.solar_kw / 150 * 100).toFixed(0)}%</span> of 150kW capacity`;
  document.getElementById('kpi-wind-sub').innerHTML   = `<span class="trend-up">▲ ${(d.wind_kw / 80 * 100).toFixed(0)}%</span> of 80kW capacity`;
  document.getElementById('kpi-battery-sub').innerHTML = d.battery_charge_rate > 0 ? `<span class="trend-up">↑ Charging ${d.battery_charge_rate.toFixed(0)}kW</span>` : d.battery_discharge_rate > 0 ? `<span class="trend-down">↓ Discharging ${d.battery_discharge_rate.toFixed(0)}kW</span>` : '● Standby';
  document.getElementById('kpi-grid-sub').textContent = gridLabel;

  // renewable chip
  document.getElementById('ren-pct-chip').textContent = `🌱 ${d.renewable_pct}% Renewable`;

  // Flow diagram nodes
  document.getElementById('fn-solar').textContent   = `${d.solar_kw.toFixed(1)} kW`;
  document.getElementById('fn-wind').textContent    = `${d.wind_kw.toFixed(1)} kW`;
  document.getElementById('fn-battery').textContent = `${d.battery_soc.toFixed(0)}%`;
  document.getElementById('fn-load').textContent    = `${d.load_kw.toFixed(1)} kW`;
  document.getElementById('fn-grid').textContent    = `${d.grid_kw > 0 ? '+' : ''}${d.grid_kw.toFixed(1)} kW`;

  // Update timestamp
  document.getElementById('lastUpdated').textContent = '↻ ' + new Date().toLocaleTimeString('en-IN', { hour12: false });
}

// ═══════════════════════════════════════════════════
//  ANALYTICS
// ═══════════════════════════════════════════════════
let dailyChart, sourceChart, analyticsRange = '7d';

async function loadAnalytics() {
  const [days, summary] = await Promise.all([
    api('/api/analytics/daily?days=' + (analyticsRange === '7d' ? 7 : 30)),
    api('/api/analytics/summary')
  ]);
  if (!days || !summary) return;

  // Summary row
  document.getElementById('sum-solar').textContent    = summary.solar_kwh;
  document.getElementById('sum-wind').textContent     = summary.wind_kwh;
  document.getElementById('sum-ren-pct').textContent  = summary.renewable_pct + '%';
  document.getElementById('sum-saved').textContent    = '₹' + summary.cost_saved_inr.toLocaleString('en-IN');

  // Daily bar chart
  const labels = days.map(d => d.label);
  const solarD = days.map(d => d.solar_kwh);
  const windD  = days.map(d => d.wind_kwh);
  const gridD  = days.map(d => d.grid_kwh);

  if (dailyChart) dailyChart.destroy();
  const dc = document.getElementById('dailyChart').getContext('2d');
  dailyChart = new Chart(dc, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { label: 'Solar kWh', data: solarD, backgroundColor: 'rgba(245,158,11,0.75)', borderRadius: 6, stack: 'a' },
        { label: 'Wind kWh',  data: windD,  backgroundColor: 'rgba(96,165,250,0.75)',  borderRadius: 6, stack: 'a' },
        { label: 'Grid kWh',  data: gridD,  backgroundColor: 'rgba(167,139,250,0.5)',  borderRadius: 6, stack: 'a' },
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { position: 'top', align: 'end', labels: { boxWidth: 10 } }, tooltip: { backgroundColor: 'rgba(13,20,37,0.95)', borderColor: 'rgba(255,255,255,0.1)', borderWidth: 1 } },
      scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { callback: v => v + ' kWh' } } }
    }
  });

  // Source donut
  const totalSolar = solarD.reduce((a, b) => a + b, 0);
  const totalWind  = windD.reduce((a, b) => a + b, 0);
  const totalGrid  = gridD.reduce((a, b) => a + b, 0);
  if (sourceChart) sourceChart.destroy();
  sourceChart = new Chart(document.getElementById('sourceChart').getContext('2d'), {
    type: 'doughnut',
    data: {
      labels: ['Solar', 'Wind', 'Grid'],
      datasets: [{ data: [totalSolar, totalWind, totalGrid], backgroundColor: ['rgba(245,158,11,.8)', 'rgba(96,165,250,.8)', 'rgba(167,139,250,.6)'], borderColor: ['#f59e0b', '#60a5fa', '#a78bfa'], borderWidth: 2, hoverOffset: 8 }]
    },
    options: {
      responsive: true, maintainAspectRatio: false, cutout: '68%',
      plugins: { legend: { position: 'bottom', labels: { padding: 16, boxWidth: 12 } }, tooltip: { callbacks: { label: ctx => ` ${ctx.label}: ${ctx.parsed.toFixed(0)} kWh` } } }
    }
  });

  // Utilization bars
  const bars = [
    { label: 'Solar', pct: summary.solar_pct, color: '#f59e0b' },
    { label: 'Wind',  pct: summary.wind_pct,  color: '#60a5fa' },
    { label: 'Grid',  pct: summary.grid_pct,  color: '#a78bfa' },
    { label: 'Total Renewable', pct: summary.renewable_pct, color: '#00d4aa' },
  ];
  document.getElementById('utilizationBars').innerHTML = bars.map(b => `
    <div class="stat-bar-wrap">
      <div class="stat-bar-label"><span>${b.label}</span><span>${b.pct.toFixed(1)}%</span></div>
      <div class="stat-bar"><div class="stat-bar-fill" style="width:${b.pct}%;background:${b.color}"></div></div>
    </div>`).join('');
}

function setRange(range, el) {
  analyticsRange = range;
  document.querySelectorAll('.rtab').forEach(t => t.classList.remove('active'));
  el.classList.add('active');
  loadAnalytics();
}

// ═══════════════════════════════════════════════════
//  FORECAST
// ═══════════════════════════════════════════════════
let forecastChart, demandChart;

async function loadForecast() {
  const [data, summary] = await Promise.all([
    api('/api/forecast/48h'),
    api('/api/forecast/summary')
  ]);
  if (!data || !summary) return;

  // Summary
  const n24 = summary.next_24h;
  document.getElementById('fc-solar').textContent  = n24.avg_solar_kw;
  document.getElementById('fc-wind').textContent   = n24.avg_wind_kw;
  document.getElementById('fc-demand').textContent = n24.avg_demand_kw;
  document.getElementById('fc-peak').textContent   = n24.peak_solar_kw;

  const labels  = data.map((d, i) => i % 6 === 0 ? d.label : '');
  const solar   = data.map(d => d.solar_kw);
  const wind    = data.map(d => d.wind_kw);
  const demand  = data.map(d => d.demand_kw);
  const solarHi = data.map(d => d.solar_high);
  const solarLo = data.map(d => d.solar_low);
  const windHi  = data.map(d => d.wind_high);
  const windLo  = data.map(d => d.wind_low);

  if (forecastChart) forecastChart.destroy();
  forecastChart = new Chart(document.getElementById('forecastChart').getContext('2d'), {
    type: 'line',
    data: {
      labels,
      datasets: [
        { label: 'Solar High', data: solarHi, borderColor: 'transparent', backgroundColor: 'rgba(245,158,11,0.12)', fill: '+1', pointRadius: 0, tension: 0.4 },
        { label: 'Solar kW',  data: solar,   borderColor: '#f59e0b', backgroundColor: 'transparent', borderWidth: 2, pointRadius: 0, tension: 0.4 },
        { label: 'Solar Low', data: solarLo, borderColor: 'transparent', backgroundColor: 'rgba(245,158,11,0.12)', fill: '-1', pointRadius: 0, tension: 0.4 },
        { label: 'Wind High', data: windHi,  borderColor: 'transparent', backgroundColor: 'rgba(96,165,250,0.1)', fill: '+1', pointRadius: 0, tension: 0.4 },
        { label: 'Wind kW',   data: wind,    borderColor: '#60a5fa', backgroundColor: 'transparent', borderWidth: 2, pointRadius: 0, tension: 0.4 },
        { label: 'Wind Low',  data: windLo,  borderColor: 'transparent', backgroundColor: 'rgba(96,165,250,0.1)', fill: '-1', pointRadius: 0, tension: 0.4 },
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      interaction: { intersect: false, mode: 'index' },
      plugins: {
        legend: { labels: { filter: l => !l.text.includes('High') && !l.text.includes('Low'), boxWidth: 12 } },
        tooltip: { filter: i => !i.dataset.label.includes('High') && !i.dataset.label.includes('Low'), backgroundColor: 'rgba(13,20,37,0.95)', borderColor: 'rgba(255,255,255,0.1)', borderWidth: 1 }
      },
      scales: { x: { grid: { display: false }, ticks: { maxRotation: 0 } }, y: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { callback: v => v + ' kW' } } }
    }
  });

  // Demand vs renewable
  if (demandChart) demandChart.destroy();
  demandChart = new Chart(document.getElementById('demandChart').getContext('2d'), {
    type: 'line',
    data: {
      labels: data.slice(0, 24).map(d => d.label),
      datasets: [
        { label: 'Demand kW',   data: demand.slice(0, 24),                                           borderColor: '#00d4aa', borderWidth: 2.5, pointRadius: 0, tension: 0.4, fill: false },
        { label: 'Renewable kW',data: data.slice(0, 24).map(d => d.solar_kw + d.wind_kw),            borderColor: '#22c55e', borderWidth: 2, pointRadius: 0, tension: 0.4, fill: false, borderDash: [4, 3] },
        { label: 'Net (kW)',    data: data.slice(0, 24).map(d => d.net_renewable),                   borderColor: '#a78bfa', borderWidth: 1.5, pointRadius: 0, tension: 0.4, fill: { target: 'origin', above: 'rgba(34,197,94,0.1)', below: 'rgba(239,68,68,0.1)' } },
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      interaction: { intersect: false, mode: 'index' },
      plugins: { legend: { position: 'top', align: 'end', labels: { boxWidth: 12 } }, tooltip: { backgroundColor: 'rgba(13,20,37,0.95)', borderColor: 'rgba(255,255,255,0.1)', borderWidth: 1 } },
      scales: { x: { grid: { display: false } }, y: { grid: { color: 'rgba(255,255,255,0.04)' } } }
    }
  });
}

// ═══════════════════════════════════════════════════
//  RECOMMENDATIONS
// ═══════════════════════════════════════════════════
const iconMap = {
  'battery-warning': '⚠️', 'battery-low': '🔋', 'charging': '⚡',
  'zap': '⚡', 'clock': '⏰', 'sun': '☀️', 'upload': '📤',
  'wind': '🌬️', 'check-circle': '✅'
};

async function loadRecommendations() {
  const data = await api('/api/recommendations/');
  if (!data) return;
  const grid = document.getElementById('recGrid');
  if (!data.recommendations.length) { grid.innerHTML = '<div class="loading-overlay">No recommendations available</div>'; return; }
  grid.innerHTML = data.recommendations.map(r => `
    <div class="rec-card ${r.priority}">
      <div class="rec-icon ${r.priority}">${iconMap[r.icon] || '📌'}</div>
      <div class="rec-body">
        <div class="rec-header">
          <div class="rec-title">${r.title}</div>
          <span class="rec-badge badge-${r.priority}">${r.priority}</span>
          <span class="chip blue" style="font-size:.65rem">${r.category}</span>
        </div>
        <div class="rec-desc">${r.description}</div>
        <div class="rec-footer">
          ${r.saving_label ? `<span class="rec-saving">💰 ${r.saving_label}</span>` : '<span></span>'}
          <button class="rec-action">→ ${r.action}</button>
        </div>
      </div>
    </div>`).join('');
}

// ═══════════════════════════════════════════════════
//  CARBON
// ═══════════════════════════════════════════════════
let carbonChart, carbonPieChart;

async function loadCarbon() {
  const [savings, trend, realtime] = await Promise.all([
    api('/api/carbon/savings?range=24h'),
    api('/api/carbon/trend'),
    api('/api/energy/realtime')
  ]);
  if (!savings) return;

  document.getElementById('c-saved').textContent = savings.co2_saved_kg.toFixed(0);
  document.getElementById('c-trees').textContent = savings.trees_equivalent.toFixed(0);
  document.getElementById('c-ren').textContent   = savings.renewable_pct.toFixed(1) + '%';
  document.getElementById('c-cost').textContent  = '₹' + savings.cost_saved_inr.toLocaleString('en-IN');

  if (!trend) return;
  const labels   = trend.map(d => d.label);
  const saved    = trend.map(d => d.co2_saved_kg);
  const emitted  = trend.map(d => d.co2_emitted_kg);
  const renPct   = trend.map(d => d.renewable_pct);

  if (carbonChart) carbonChart.destroy();
  carbonChart = new Chart(document.getElementById('carbonChart').getContext('2d'), {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { label: 'CO₂ Saved (kg)',    data: saved,   backgroundColor: 'rgba(34,197,94,0.75)',  borderRadius: 6, stack: 's' },
        { label: 'CO₂ Emitted (kg)',  data: emitted, backgroundColor: 'rgba(239,68,68,0.55)',  borderRadius: 6, stack: 's' },
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { position: 'top', align: 'end', labels: { boxWidth: 10 } }, tooltip: { backgroundColor: 'rgba(13,20,37,0.95)', borderColor: 'rgba(255,255,255,0.1)', borderWidth: 1 } },
      scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: false, grid: { color: 'rgba(255,255,255,0.04)' } } }
    }
  });

  if (carbonPieChart) carbonPieChart.destroy();
  carbonPieChart = new Chart(document.getElementById('carbonPieChart').getContext('2d'), {
    type: 'doughnut',
    data: {
      labels: ['Solar', 'Wind', 'Grid'],
      datasets: [{ data: [savings.renewable_kwh * 0.55, savings.renewable_kwh * 0.45, savings.grid_kwh], backgroundColor: ['rgba(245,158,11,.8)', 'rgba(96,165,250,.8)', 'rgba(167,139,250,.55)'], borderColor: ['#f59e0b', '#60a5fa', '#a78bfa'], borderWidth: 2, hoverOffset: 8 }]
    },
    options: {
      responsive: true, maintainAspectRatio: false, cutout: '70%',
      plugins: { legend: { position: 'bottom', labels: { padding: 14, boxWidth: 12 } }, tooltip: { callbacks: { label: ctx => ` ${ctx.label}: ${ctx.parsed.toFixed(0)} kWh` } } }
    }
  });
}

function exportCSV() {
  const rows = [['Metric','Value'],['CO2 Saved (kg)','See dashboard'],['Trees Equivalent','See dashboard']];
  const csv  = rows.map(r => r.join(',')).join('\n');
  const a = document.createElement('a');
  a.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv);
  a.download = 'greengrid_carbon_report.csv';
  a.click();
}

// ═══════════════════════════════════════════════════
//  ALERTS
// ═══════════════════════════════════════════════════
async function loadAlerts() {
  const data = await api('/api/alerts/');
  if (!data) return;

  const count = data.critical + data.warnings;
  document.getElementById('alertBadge').textContent = count;
  document.getElementById('notifBadge').textContent = count;
  document.getElementById('notifBadge').style.display = count > 0 ? 'block' : 'none';

  const list = document.getElementById('alertList');
  list.innerHTML = data.alerts.map(a => `
    <div class="alert-item ${a.severity} ${a.acknowledged ? 'acknowledged' : ''}" id="alert-${a.id}">
      <div class="alert-sev ${a.severity}">${a.severity === 'critical' ? '🔴' : a.severity === 'warning' ? '🟡' : '🟢'}</div>
      <div class="alert-body">
        <div class="alert-title">${a.title}</div>
        <div class="alert-msg">${a.message}</div>
        <div class="alert-meta">
          <span class="alert-time">${new Date(a.timestamp).toLocaleString('en-IN')}</span>
          ${!a.acknowledged ? `<button class="ack-btn" onclick="ackAlert('${a.id}')">✓ Acknowledge</button>` : '<span style="color:var(--text3);font-size:.7rem">✓ Acknowledged</span>'}
        </div>
      </div>
    </div>`).join('');
}

async function ackAlert(id) {
  const r = await fetch(`${API}/api/alerts/acknowledge/${id}`, { method: 'POST', headers: { Authorization: `Bearer ${TOKEN()}` } });
  if (r.ok) {
    showToast('Alert acknowledged', 'success');
    loadAlerts();
  } else {
    showToast('Failed to acknowledge alert', 'error');
  }
}

// ═══════════════════════════════════════════════════
//  SETTINGS
// ═══════════════════════════════════════════════════
async function loadSettings() {
  const s = await api('/api/settings/');
  if (!s) return;

  // Thresholds
  if (s.grid_import_limit) { 
    document.getElementById('set-grid-limit').value = s.grid_import_limit;
    document.getElementById('v-grid').textContent = s.grid_import_limit + ' kW';
  }
  if (s.battery_critical) {
    document.getElementById('set-battery-min').value = s.battery_critical;
    document.getElementById('v-bat').textContent = s.battery_critical + '%';
  }
  if (s.max_charge_rate) {
    document.getElementById('set-battery-max-charge').value = s.max_charge_rate;
    document.getElementById('v-charger').textContent = s.max_charge_rate + ' kW';
  }
  if (s.solar_alert_threshold) {
    document.getElementById('set-solar-alert').value = s.solar_alert_threshold;
    document.getElementById('v-solar-thr').textContent = s.solar_alert_threshold + ' kW';
  }

  // Toggles
  document.getElementById('toggle-battery-alert').checked = s.battery_critical_alerts !== false;
  document.getElementById('toggle-grid-alert').checked    = s.grid_dependency_alerts !== false;
  document.getElementById('toggle-low-ren-alert').checked = s.low_renewable_alerts !== false;
  document.getElementById('toggle-export-notif').checked  = s.grid_export_notif === true;
  document.getElementById('toggle-email-alerts').checked  = s.email_alerts !== false;
  
  if (s.auto_refresh !== undefined) {
    document.getElementById('autoRefreshToggle').checked = s.auto_refresh;
    toggleAutoRefresh(s.auto_refresh);
  }
}

async function saveSettings() {
  const btn = event.target;
  const oldText = btn.textContent;
  btn.innerHTML = '<div class="spin" style="width:14px;height:14px;margin-right:5px"></div> Saving…';
  btn.disabled = true;

  const body = {
    grid_import_limit: parseInt(document.getElementById('set-grid-limit').value),
    battery_critical: parseInt(document.getElementById('set-battery-min').value),
    max_charge_rate: parseInt(document.getElementById('set-battery-max-charge').value),
    solar_alert_threshold: parseInt(document.getElementById('set-solar-alert').value),
    battery_critical_alerts: document.getElementById('toggle-battery-alert').checked,
    grid_dependency_alerts: document.getElementById('toggle-grid-alert').checked,
    low_renewable_alerts: document.getElementById('toggle-low-ren-alert').checked,
    grid_export_notif: document.getElementById('toggle-export-notif').checked,
    email_alerts: document.getElementById('toggle-email-alerts').checked,
    auto_refresh: document.getElementById('autoRefreshToggle').checked
  };

  const r = await fetch(`${API}/api/settings/`, {
    method: 'POST',
    headers: { 
      'Authorization': `Bearer ${TOKEN()}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });

  btn.disabled = false;
  if (r.ok) {
    btn.textContent = '✅ Saved!';
    showToast('System settings updated successfully', 'success');
    setTimeout(() => btn.textContent = oldText, 2000);
  } else {
    btn.textContent = '❌ Failed';
    showToast('Failed to update settings', 'error');
    setTimeout(() => btn.textContent = oldText, 2000);
  }
}

let autoRefresh = true;
let refreshInterval;
function toggleAutoRefresh(enabled) {
  autoRefresh = enabled;
  if (enabled) startRefresh();
  else clearInterval(refreshInterval);
}

// ═══════════════════════════════════════════════════
//  POLLING ENGINE
// ═══════════════════════════════════════════════════
async function refreshDashboard() {
  if (currentSection === 'dashboard') {
    await Promise.all([loadRealtime(), loadHistory()]);
  }
  if (currentSection === 'alerts') loadAlerts();
}

function startRefresh() {
  clearInterval(refreshInterval);
  refreshInterval = setInterval(refreshDashboard, 5000);
}

// ═══════════════════════════════════════════════════
//  INIT
// ═══════════════════════════════════════════════════
(async function init() {
  await loadSettings(); // load thresholds etc first
  await Promise.all([loadRealtime(), loadHistory()]);
  await loadAlerts(); 
  if (autoRefresh) startRefresh();
})();

// ═══════════════════════════════════════════════════
//  AI ASSISTANT
// ═══════════════════════════════════════════════════
let chatOpen = false;
let chatHistory = [{ role: 'assistant', content: "Hello! I'm your AI Energy Assistant. How can I help you optimize your microgrid today?" }];

function toggleChat() {
  chatOpen = !chatOpen;
  document.getElementById('chatNode').classList.toggle('active', chatOpen);
  if (chatOpen) document.getElementById('chatInput').focus();
}

async function handleChatSubmit(e) {
  e.preventDefault();
  const input = document.getElementById('chatInput');
  const msg = input.value.trim();
  if (!msg) return;

  // Add user message
  appendMessage('user', msg);
  chatHistory.push({ role: 'user', content: msg });
  input.value = '';

  // Show thinking
  const thinkingId = 'thinking-' + Date.now();
  appendMessage('bot', '<div class="spin" style="width:12px;height:12px;display:inline-block"></div> Thinking...', thinkingId);

  try {
    const r = await fetch(`${API}/api/ai/chat`, {
      method: 'POST',
      headers: { 
        'Authorization': `Bearer ${TOKEN()}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ messages: chatHistory.slice(-10) }) // Send last 10 messages
    });
    
    const data = await r.json();
    document.getElementById(thinkingId).remove();
    
    if (data.response) {
      appendMessage('bot', data.response);
      chatHistory.push({ role: 'assistant', content: data.response });
    } else {
      appendMessage('bot', 'Sorry, I encountered an error. Please try again.');
    }
  } catch (err) {
    console.error('Chat error:', err);
    document.getElementById(thinkingId).remove();
    appendMessage('bot', 'Network error. AI Assistant is currently offline.');
  }
}

function appendMessage(role, text, id = null) {
  const container = document.getElementById('chatMessages');
  const m = document.createElement('div');
  m.className = `msg ${role}`;
  if (id) m.id = id;
  m.innerHTML = text; // Using innerHTML to allow for small markup if needed
  container.appendChild(m);
  container.scrollTop = container.scrollHeight;
}

// Expose to window for HTML onclick handlers (needed because of type="module")
window.navigate   = navigate;
window.logout     = logout;
window.setRange   = setRange;
window.ackAlert   = ackAlert;
window.saveSettings = saveSettings;
window.toggleChat = toggleChat;
window.handleChatSubmit = handleChatSubmit;
window.exportCSV  = exportCSV;
window.toggleAutoRefresh = toggleAutoRefresh;

// Register Service Worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').then(reg => {
      console.log('SW Registered:', reg.scope);
    }).catch(err => {
      console.log('SW Registration Failed:', err);
    });
  });
}
