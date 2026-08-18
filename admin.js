const user = requireRole('admin');

const ADMIN_NAV = [
  { key: 'dashboard', href: '/admin/dashboard.html', label: 'Dashboard', icon: '🏠' },
  { key: 'users', href: '/admin/users.html', label: 'Manage Users', icon: '👤' },
  { key: 'departments', href: '/admin/departments.html', label: 'Departments & Faculties', icon: '🏢' }
];

document.addEventListener('DOMContentLoaded', async () => {
  if (!user) return;
  renderLayout({ pageTitle: 'System Administrator Dashboard', activeNav: 'dashboard', navItems: ADMIN_NAV });

  const [summary, users, departments] = await Promise.all([
    apiRequest('/reports/summary'),
    apiRequest('/users'),
    apiRequest('/departments')
  ]);

  const activeUsers = users.users.filter(u => u.is_active).length;
  document.getElementById('stat-cards').innerHTML = `
    <div class="card stat-card"><div class="stat-label">Total Staff Accounts</div><div class="stat-value">${users.users.length}</div></div>
    <div class="card stat-card"><div class="stat-label">Active Accounts</div><div class="stat-value">${activeUsers}</div></div>
    <div class="card stat-card"><div class="stat-label">Departments</div><div class="stat-value">${departments.departments.length}</div></div>
    <div class="card stat-card"><div class="stat-label">Total Leave Requests</div><div class="stat-value">${summary.byStatus.reduce((a, s) => a + s.total, 0)}</div></div>
  `;

  document.getElementById('status-body').innerHTML = summary.byStatus.length
    ? summary.byStatus.map(s => `<tr><td><span class="badge ${s.status}">${statusLabel(s.status)}</span></td><td>${s.total}</td></tr>`).join('')
    : `<tr><td colspan="2" class="empty-state">No data yet.</td></tr>`;

  document.getElementById('dept-body').innerHTML = summary.byDepartment.length
    ? summary.byDepartment.map(d => `<tr><td>${d.department_name}</td><td>${d.total}</td></tr>`).join('')
    : `<tr><td colspan="2" class="empty-state">No data yet.</td></tr>`;
});
