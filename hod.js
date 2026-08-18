const user = requireRole('hod');
let activeDecisionId = null;
let leaveTypesCache = [];

document.addEventListener('DOMContentLoaded', () => {
  if (!user) return;

  renderLayout({
    pageTitle: 'Head of Department Dashboard',
    activeNav: 'dashboard',
    navItems: [
      { key: 'dashboard', href: '/hod/dashboard.html', label: 'Dashboard', icon: '🏠' },
      { key: 'reports', href: '/hod/reports.html', label: 'Department Reports', icon: '📊' }
    ]
  });

  loadLeaveTypes();
  loadPending();
  loadMyRequests();

  document.getElementById('apply-form').addEventListener('submit', submitLeaveApplication);
  document.getElementById('leave_type_id').addEventListener('change', updateDocumentField);
});

async function loadLeaveTypes() {
  const data = await apiRequest('/leave/types');
  leaveTypesCache = data.leaveTypes;
  document.getElementById('leave_type_id').innerHTML =
    data.leaveTypes.map(t => `<option value="${t.leave_type_id}">${t.type_name}</option>`).join('');
  updateDocumentField();
}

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

async function loadPending() {
  const data = await apiRequest('/leave/pending');
  const tbody = document.getElementById('pending-body');

  document.getElementById('stat-cards').innerHTML = `
    <div class="card stat-card"><div class="stat-label">Awaiting My Approval</div><div class="stat-value">${data.requests.length}</div></div>
    <div class="card stat-card"><div class="stat-label">Department</div><div class="stat-value" style="font-size:16px;">${user.staff_id}</div></div>
    <div class="card stat-card"><div class="stat-label">Today</div><div class="stat-value" style="font-size:16px;">${new Date().toLocaleDateString('en-GB')}</div></div>
    <div class="card stat-card"><div class="stat-label">Role</div><div class="stat-value" style="font-size:16px;">HOD</div></div>
  `;

  if (data.requests.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="empty-state">No pending requests in your department. 🎉</td></tr>`;
    return;
  }
  tbody.innerHTML = data.requests.map(r => `
    <tr>
      <td>${r.full_name}<div class="muted">${r.staff_id}</div></td>
      <td>${r.type_name}</td>
      <td>${formatDate(r.start_date)}</td>
      <td>${formatDate(r.end_date)}</td>
      <td>${r.days_requested}</td>
      <td style="max-width:220px;">${r.reason}</td>
      <td><button class="btn btn-primary btn-sm" onclick='openDecideModal(${JSON.stringify(r)})'>Review</button></td>
    </tr>`).join('');
}

async function loadMyRequests() {
  const data = await apiRequest('/leave/my-requests');
  const tbody = document.getElementById('requests-body');
  tbody.innerHTML = data.requests.length
    ? data.requests.map(r => `
        <tr>
          <td>${r.type_name}</td><td>${formatDate(r.start_date)}</td><td>${formatDate(r.end_date)}</td>
          <td>${r.days_requested}</td><td><span class="badge ${r.status}">${statusLabel(r.status)}</span></td>
          <td>${formatDate(r.applied_at)}</td>
        </tr>`).join('')
    : `<tr><td colspan="6" class="empty-state">You haven't applied for any leave yet.</td></tr>`;
}

function openDecideModal(r) {
  activeDecisionId = r.request_id;
  document.getElementById('decide-details').innerHTML =
    `<strong>${r.full_name}</strong> (${r.staff_id}) is requesting <strong>${r.days_requested} day(s)</strong> of
     <strong>${r.type_name}</strong> from ${formatDate(r.start_date)} to ${formatDate(r.end_date)}.<br><br>
     <em>"${r.reason}"</em>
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
    showToast(`Request ${action}.`);
    closeDecideModal();
    loadPending();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openApplyModal() { document.getElementById('apply-modal').classList.add('open'); }
function closeApplyModal() { document.getElementById('apply-modal').classList.remove('open'); document.getElementById('apply-form').reset(); }

async function submitLeaveApplication(e) {
  e.preventDefault();
  const btn = document.getElementById('apply-submit-btn');
  btn.disabled = true;
  try {
    const formData = new FormData();
    formData.append('leave_type_id', document.getElementById('leave_type_id').value);
    formData.append('start_date', document.getElementById('start_date').value);
    formData.append('end_date', document.getElementById('end_date').value);
    formData.append('reason', document.getElementById('reason').value);
    const documentFile = document.getElementById('document').files[0];
    if (documentFile) formData.append('document', documentFile);

    await apiRequest('/leave/apply', { method: 'POST', body: formData });
    showToast('Leave request submitted.');
    closeApplyModal();
    loadMyRequests();
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btn.disabled = false;
  }
}
