/**
 * Renders the sidebar navigation and topbar (with notification bell) that is
 * shared across every role-specific dashboard, then wires up common behavior.
 *
 * Usage: call renderLayout({ role, activeNav, navItems, pageTitle }) from each page.
 */
function renderLayout({ navItems, activeNav, pageTitle }) {
  const user = getUser();
  if (!user) return;

  const roleLabels = {
    employee: 'Employee', hod: 'Head of Department', dean: 'Dean',
    hr: 'HR Administrator', admin: 'System Administrator'
  };

  document.getElementById('sidebar').innerHTML = `
    <div class="brand">Federal University Otuoke</div>
    <div class="brand-sub">Leave Management System</div>
    <nav>
      ${navItems.map(item => `
        <a href="${item.href}" class="${item.key === activeNav ? 'active' : ''}" onclick="closeSidebar()">${item.icon} &nbsp;${item.label}</a>
      `).join('')}
      <div class="logout-btn">
        <button onclick="logout()">🚪 &nbsp;Logout</button>
      </div>
    </nav>
  `;

  document.getElementById('topbar').innerHTML = `
    <div class="topbar-left">
      <button class="menu-toggle" onclick="toggleSidebar()" aria-label="Toggle menu">☰</button>
      <div>
        <h1>${pageTitle}</h1>
        <span class="muted">${roleLabels[user.role] || user.role}</span>
      </div>
    </div>
    <div class="user-chip">
      <button class="theme-toggle" onclick="toggleTheme()" aria-label="Toggle dark mode" title="Toggle dark mode">🌙</button>
      <div class="bell-wrap" onclick="toggleNotificationPanel()">
        🔔
        <span class="bell-count" id="bell-count" style="display:none;">0</span>
      </div>
      <div>
        <div style="font-weight:600; font-size:14px;">${user.full_name}</div>
        <div class="muted" style="font-size:12px;">${user.staff_id}</div>
      </div>
    </div>
  `;

  injectSidebarBackdrop();
  injectNotificationPanel();
  loadNotifications();
  if (window.initTheme) initTheme(); // sync the toggle icon we just rendered with the saved theme
}

function injectSidebarBackdrop() {
  if (document.getElementById('sidebar-backdrop')) return;
  const div = document.createElement('div');
  div.id = 'sidebar-backdrop';
  div.className = 'sidebar-backdrop';
  div.onclick = closeSidebar;
  document.body.appendChild(div);
}

function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('open');
  document.getElementById('sidebar-backdrop').classList.toggle('open');
}

function closeSidebar() {
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  if (sidebar) sidebar.classList.remove('open');
  if (backdrop) backdrop.classList.remove('open');
}

function injectNotificationPanel() {
  if (document.getElementById('notif-panel')) return;
  const div = document.createElement('div');
  div.id = 'notif-panel';
  div.className = 'modal-overlay';
  div.innerHTML = `
    <div class="modal-box">
      <div class="flex-between">
        <h2>Notifications</h2>
        <button class="btn btn-outline btn-sm" onclick="markAllRead()">Mark all read</button>
      </div>
      <div id="notif-list"></div>
      <div style="text-align:right; margin-top:12px;">
        <button class="btn btn-outline btn-sm" onclick="toggleNotificationPanel()">Close</button>
      </div>
    </div>`;
  document.body.appendChild(div);
}

function toggleNotificationPanel() {
  document.getElementById('notif-panel').classList.toggle('open');
}

async function loadNotifications() {
  try {
    const data = await apiRequest('/notifications');
    const bell = document.getElementById('bell-count');
    if (data.unread_count > 0) {
      bell.style.display = 'inline-block';
      bell.textContent = data.unread_count;
    } else {
      bell.style.display = 'none';
    }
    const list = document.getElementById('notif-list');
    list.innerHTML = data.notifications.length
      ? data.notifications.map(n => `
          <div style="padding:10px 0; border-bottom:1px solid var(--border); ${n.is_read ? 'opacity:.6;' : ''}">
            <div style="font-size:13.5px;">${n.message}</div>
            <div class="muted" style="font-size:11.5px; margin-top:3px;">${new Date(n.created_at).toLocaleString()}</div>
          </div>`).join('')
      : `<p class="muted">No notifications yet.</p>`;
  } catch (e) { /* fail silently on dashboards */ }
}

async function markAllRead() {
  await apiRequest('/notifications/read-all', { method: 'PUT' });
  loadNotifications();
}

// Poll notifications every 30s so approvers see new requests without refreshing
setInterval(() => { if (getToken()) loadNotifications(); }, 30000);
