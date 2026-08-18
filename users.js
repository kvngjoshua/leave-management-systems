const user = requireRole('admin');
const ADMIN_NAV = [
  { key: 'dashboard', href: '/admin/dashboard.html', label: 'Dashboard', icon: '🏠' },
  { key: 'users', href: '/admin/users.html', label: 'Manage Users', icon: '👤' },
  { key: 'departments', href: '/admin/departments.html', label: 'Departments & Faculties', icon: '🏢' }
];

let departmentsCache = [], facultiesCache = [];

document.addEventListener('DOMContentLoaded', async () => {
  if (!user) return;
  renderLayout({ pageTitle: 'Manage Staff Accounts', activeNav: 'users', navItems: ADMIN_NAV });
  await loadDropdownData();
  loadUsers();
  document.getElementById('user-form').addEventListener('submit', submitUserForm);
});

async function loadDropdownData() {
  const depts = await apiRequest('/departments');
  const facs = await apiRequest('/departments/faculties');
  departmentsCache = depts.departments;
  facultiesCache = facs.faculties;
  document.getElementById('department_id').innerHTML += departmentsCache.map(d => `<option value="${d.department_id}">${d.department_name}</option>`).join('');
  document.getElementById('faculty_id').innerHTML += facultiesCache.map(f => `<option value="${f.faculty_id}">${f.faculty_name}</option>`).join('');
}

async function loadUsers() {
  const data = await apiRequest('/users');
  document.getElementById('users-body').innerHTML = data.users.map(u => `
    <tr>
      <td>${u.staff_id}</td>
      <td>${u.full_name}</td>
      <td>${u.email}</td>
      <td style="text-transform:uppercase;">${u.role}</td>
      <td>${u.department_name || u.faculty_name || '—'}</td>
      <td>${u.is_active ? '<span class="badge approved">Active</span>' : '<span class="badge rejected">Inactive</span>'}</td>
      <td class="gap-8">
        <button class="btn btn-outline btn-sm" onclick="openEditModal(${u.user_id})">Edit</button>
        <button class="btn btn-outline btn-sm" onclick="openResetModal(${u.user_id})">Reset PW</button>
        <button class="btn ${u.is_active ? 'btn-danger' : 'btn-primary'} btn-sm" onclick="toggleStatus(${u.user_id}, ${u.is_active ? 0 : 1})">${u.is_active ? 'Deactivate' : 'Activate'}</button>
      </td>
    </tr>`).join('');
}

function toggleRoleFields() {
  const role = document.getElementById('role').value;
  document.getElementById('department-field').style.display = (role === 'employee' || role === 'hod') ? 'block' : 'none';
  document.getElementById('faculty-field').style.display = (role === 'dean') ? 'block' : 'none';
}

function openCreateModal() {
  document.getElementById('user-modal-title').textContent = 'Create Staff Account';
  document.getElementById('user-form').reset();
  document.getElementById('edit-user-id').value = '';
  document.getElementById('password-field').style.display = 'block';
  document.getElementById('password').required = true;
  toggleRoleFields();
  document.getElementById('user-modal').classList.add('open');
}

async function openEditModal(id) {
  const data = await apiRequest(`/users/${id}`);
  const u = data.user;
  document.getElementById('user-modal-title').textContent = 'Edit Staff Account';
  document.getElementById('edit-user-id').value = u.user_id;
  document.getElementById('staff_id').value = u.staff_id;
  document.getElementById('staff_id').disabled = true;
  document.getElementById('full_name').value = u.full_name;
  document.getElementById('email').value = u.email;
  document.getElementById('role').value = u.role;
  document.getElementById('phone').value = u.phone || '';
  document.getElementById('date_employed').value = u.date_employed ? u.date_employed.split('T')[0] : '';
  document.getElementById('department_id').value = u.department_id || '';
  document.getElementById('faculty_id').value = u.faculty_id || '';
  document.getElementById('password-field').style.display = 'none';
  document.getElementById('password').required = false;
  toggleRoleFields();
  document.getElementById('user-modal').classList.add('open');
}

function closeUserModal() {
  document.getElementById('user-modal').classList.remove('open');
  document.getElementById('staff_id').disabled = false;
}

async function submitUserForm(e) {
  e.preventDefault();
  const id = document.getElementById('edit-user-id').value;
  const payload = {
    staff_id: document.getElementById('staff_id').value,
    full_name: document.getElementById('full_name').value,
    email: document.getElementById('email').value,
    role: document.getElementById('role').value,
    department_id: document.getElementById('department_id').value || null,
    faculty_id: document.getElementById('faculty_id').value || null,
    phone: document.getElementById('phone').value,
    date_employed: document.getElementById('date_employed').value || null
  };

  try {
    if (id) {
      await apiRequest(`/users/${id}`, { method: 'PUT', body: payload });
      showToast('User updated successfully.');
    } else {
      payload.password = document.getElementById('password').value;
      await apiRequest('/auth/register', { method: 'POST', body: payload });
      showToast('Staff account created successfully.');
    }
    closeUserModal();
    loadUsers();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function toggleStatus(id, activate) {
  await apiRequest(`/users/${id}/status`, { method: 'PUT', body: { is_active: activate } });
  showToast(activate ? 'Account activated.' : 'Account deactivated.');
  loadUsers();
}

function openResetModal(id) {
  document.getElementById('reset-user-id').value = id;
  document.getElementById('new_password').value = '';
  document.getElementById('reset-modal').classList.add('open');
}

async function submitPasswordReset() {
  const id = document.getElementById('reset-user-id').value;
  const new_password = document.getElementById('new_password').value;
  if (!new_password || new_password.length < 6) return showToast('Password must be at least 6 characters.', 'error');
  try {
    await apiRequest(`/users/${id}/reset-password`, { method: 'PUT', body: { new_password } });
    showToast('Password reset successfully.');
    document.getElementById('reset-modal').classList.remove('open');
  } catch (err) {
    showToast(err.message, 'error');
  }
}
