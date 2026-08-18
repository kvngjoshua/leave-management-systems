const user = requireRole('hr');
let activeDecisionId = null;

document.addEventListener('DOMContentLoaded', () => {
  if (!user) return;
  renderLayout({
    pageTitle: 'HR Administrator Dashboard',
    activeNav: 'dashboard',
    navItems: [
      { key: 'dashboard', href: '/hr/dashboard.html', label: 'Pending Approvals', icon: '✅' },
      { key: 'requests', href: '/hr/all-requests.html', label: 'All Leave Requests', icon: '📋' },
      { key: 'reports', href: '/hr/reports.html', label: 'Leave Reports', icon: '📊' },
      { key: 'staff', href: '/hr/staff.html', label: 'Staff Directory', icon: '👥' }
    ]
  });
  loadPending();
});

async function loadPending() {
  const data = await apiRequest('/leave/pending');
  const tbody = document.getElementById('pending-body');

  document.getElementById('stat-cards').innerHTML = `
    <div class="card stat-card"><div class="stat-label">Awaiting Final Approval</div><div class="stat-value">${data.requests.length}</div></div>
    <div class="card stat-card"><div class="stat-label">Today</div><div class="stat-value" style="font-size:16px;">${new Date().toLocaleDateString('en-GB')}</div></div>
    <div class="card stat-card"><div class="stat-label">Role</div><div class="stat-value" style="font-size:16px;">HR Administrator</div></div>
    <div class="card stat-card"><div class="stat-label">Scope</div><div class="stat-value" style="font-size:16px;">University-wide</div></div>
  `;

  if (data.requests.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="empty-state">No requests awaiting HR approval right now.</td></tr>`;
    return;
  }
  tbody.innerHTML = data.requests.map(r => `
    <tr>
      <td>${r.full_name}<div class="muted">${r.staff_id}</div></td>
      <td>${r.department_name || '—'}</td>
      <td>${r.type_name}</td>
      <td>${formatDate(r.start_date)}</td>
      <td>${formatDate(r.end_date)}</td>
      <td>${r.days_requested}</td>
      <td><button class="btn btn-primary btn-sm" onclick='openDecideModal(${JSON.stringify(r)})'>Review</button></td>
    </tr>`).join('');
}

function openDecideModal(r) {
  activeDecisionId = r.request_id;
  document.getElementById('decide-details').innerHTML =
    `<strong>${r.full_name}</strong> (${r.staff_id}, ${r.department_name || '—'}) is requesting
     <strong>${r.days_requested} day(s)</strong> of <strong>${r.type_name}</strong>
     from ${formatDate(r.start_date)} to ${formatDate(r.end_date)}.<br><br><em>"${r.reason}"</em>
     ${r.has_document ? `<div style="margin-top:10px;"><button type="button" class="btn btn-outline btn-sm" onclick="viewDocument(${r.request_id})">View Attached Document</button></div>` : ''}`;
  document.getElementById('decide-comments').value = '';
  document.getElementById('decide-modal').classList.add('open');
}
function closeDecideModal() { document.getElementById('decide-modal').classList.remove('open'); }

async function submitDecision(action) {
  try {
    await apiRequest(`/leave/${activeDecisionId}/decide`, {
      method: 'PUT',
      body: { action, comments: document.getElementById('decide-comments').value }
    });
    showToast(`Request ${action}. This is now the final decision.`);
    closeDecideModal();
    loadPending();
  } catch (err) {
    showToast(err.message, 'error');
  }
}
