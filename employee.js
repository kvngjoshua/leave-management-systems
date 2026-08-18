const user = requireRole('employee');
let leaveTypesCache = [];

document.addEventListener('DOMContentLoaded', () => {
  if (!user) return;
  document.getElementById('current-year').textContent = new Date().getFullYear();

  renderLayout({
    pageTitle: 'My Dashboard',
    activeNav: 'dashboard',
    navItems: [
      { key: 'dashboard', href: '/employee/dashboard.html', label: 'Dashboard', icon: '🏠' }
    ]
  });

  loadLeaveTypes();
  loadBalances();
  loadRequests();

  document.getElementById('apply-form').addEventListener('submit', submitLeaveApplication);
  document.getElementById('leave_type_id').addEventListener('change', updateDocumentField);
});

async function loadLeaveTypes() {
  const data = await apiRequest('/leave/types');
  leaveTypesCache = data.leaveTypes;
  const select = document.getElementById('leave_type_id');
  select.innerHTML = data.leaveTypes.map(t => `<option value="${t.leave_type_id}">${t.type_name} (max ${t.max_days_per_year} days/yr)</option>`).join('');
  updateDocumentField();
}

/**
 * Shows/hides and marks required the document upload field based on
 * whether the currently selected leave type needs one (e.g. Sick Leave
 * needs a doctor's report, Study Leave needs an admission letter).
 */
function updateDocumentField() {
  const select = document.getElementById('leave_type_id');
  const selectedType = leaveTypesCache.find(t => String(t.leave_type_id) === String(select.value));
  const field = document.getElementById('document-field');
  const input = document.getElementById('document');
  const label = document.getElementById('document-label');

  if (selectedType && selectedType.requires_document) {
    field.style.display = '';
    input.required = true;
    label.textContent = `${selectedType.document_label || 'Supporting Document'} (required)`;
  } else {
    field.style.display = 'none';
    input.required = false;
    input.value = '';
  }
}

async function loadBalances() {
  const data = await apiRequest('/leave/balances');
  const tbody = document.getElementById('balances-body');
  if (data.balances.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" class="empty-state">No leave balances set up yet. Contact HR.</td></tr>`;
    return;
  }
  tbody.innerHTML = data.balances.map(b => `
    <tr>
      <td>${b.type_name}</td>
      <td>${b.days_entitled}</td>
      <td>${b.days_used}</td>
      <td><strong>${b.days_entitled - b.days_used}</strong></td>
    </tr>`).join('');
}

async function loadRequests() {
  const data = await apiRequest('/leave/my-requests');
  const tbody = document.getElementById('requests-body');

  renderStatCards(data.requests);

  if (data.requests.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="empty-state">You have not submitted any leave requests yet.</td></tr>`;
    return;
  }
  tbody.innerHTML = data.requests.map(r => `
    <tr>
      <td>${r.type_name}</td>
      <td>${formatDate(r.start_date)}</td>
      <td>${formatDate(r.end_date)}</td>
      <td>${r.days_requested}</td>
      <td><span class="badge ${r.status}">${statusLabel(r.status)}</span></td>
      <td>${formatDate(r.applied_at)}</td>
      <td class="gap-8">
        <button class="btn btn-outline btn-sm" onclick="viewHistory(${r.request_id})">History</button>
        ${r.has_document ? `<button class="btn btn-outline btn-sm" onclick="viewDocument(${r.request_id})">Document</button>` : ''}
        ${r.current_stage !== 'completed' ? `<button class="btn btn-danger btn-sm" onclick="cancelRequest(${r.request_id})">Cancel</button>` : ''}
      </td>
    </tr>`).join('');
}

function renderStatCards(requests) {
  const pending = requests.filter(r => !['approved', 'rejected', 'cancelled'].includes(r.status)).length;
  const approved = requests.filter(r => r.status === 'approved').length;
  const rejected = requests.filter(r => r.status === 'rejected').length;

  document.getElementById('stat-cards').innerHTML = `
    <div class="card stat-card"><div class="stat-label">Total Requests</div><div class="stat-value">${requests.length}</div></div>
    <div class="card stat-card"><div class="stat-label">Pending</div><div class="stat-value">${pending}</div></div>
    <div class="card stat-card"><div class="stat-label">Approved</div><div class="stat-value">${approved}</div></div>
    <div class="card stat-card"><div class="stat-label">Rejected</div><div class="stat-value">${rejected}</div></div>
  `;
}

function openApplyModal() { document.getElementById('apply-modal').classList.add('open'); }
function closeApplyModal() { document.getElementById('apply-modal').classList.remove('open'); document.getElementById('apply-form').reset(); }

async function submitLeaveApplication(e) {
  e.preventDefault();
  const btn = document.getElementById('apply-submit-btn');
  btn.disabled = true; btn.textContent = 'Submitting...';
  try {
    const formData = new FormData();
    formData.append('leave_type_id', document.getElementById('leave_type_id').value);
    formData.append('start_date', document.getElementById('start_date').value);
    formData.append('end_date', document.getElementById('end_date').value);
    formData.append('reason', document.getElementById('reason').value);
    formData.append('handover_notes', document.getElementById('handover_notes').value);
    const documentFile = document.getElementById('document').files[0];
    if (documentFile) formData.append('document', documentFile);

    await apiRequest('/leave/apply', { method: 'POST', body: formData });
    showToast('Leave request submitted successfully.');
    closeApplyModal();
    loadRequests();
    loadBalances();
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btn.disabled = false; btn.textContent = 'Submit Request';
  }
}

async function cancelRequest(id) {
  if (!confirm('Cancel this leave request?')) return;
  try {
    await apiRequest(`/leave/${id}/cancel`, { method: 'PUT' });
    showToast('Request cancelled.');
    loadRequests();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function viewHistory(id) {
  const data = await apiRequest(`/leave/${id}/history`);
  const body = document.getElementById('history-body');
  body.innerHTML = data.history.length
    ? data.history.map(h => `
        <div style="padding:10px 0; border-bottom:1px solid var(--border);">
          <div><strong>${h.stage.toUpperCase()}</strong> — <span class="badge ${h.action}">${h.action}</span> by ${h.approver_name}</div>
          ${h.comments ? `<div class="muted" style="margin-top:4px;">"${h.comments}"</div>` : ''}
          <div class="muted" style="font-size:11.5px; margin-top:4px;">${new Date(h.action_date).toLocaleString()}</div>
        </div>`).join('')
    : `<p class="muted">No approval actions recorded yet — this request is still awaiting review.</p>`;
  document.getElementById('history-modal').classList.add('open');
}
