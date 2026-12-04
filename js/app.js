// ============================================================
// DeCA Manager — Controlador principal de la app
// ============================================================

const App = {
  currentView: 'dashboard',
  INACTIVITY_TIMEOUT: 30 * 60 * 1000, // 30 minutos en ms
  _inactivityTimer: null,

  // Inicializar app
  async start() {
    this.bindLoginForm();
    this.bindMenuToggle();

    const hasSession = await Auth.init();
    if (hasSession) {
      // Si cerró el navegador y vuelve después de 30min → logout
      if (this.checkInactivityExpired()) {
        await Auth.logout();
        showToast('Sesión cerrada por inactividad', 'info');
      } else {
        this.showApp();
      }
    } else {
      this.showLogin();
    }
  },

  // ====== PANTALLAS ======
  showLogin() {
    this.stopInactivityTimer();
    document.getElementById('login-screen').classList.add('active');
    document.getElementById('app-screen').classList.remove('active');
    document.getElementById('login-email').value = '';
    document.getElementById('login-password').value = '';
    document.getElementById('login-error').hidden = true;
  },

  async showApp() {
    document.getElementById('login-screen').classList.remove('active');
    document.getElementById('app-screen').classList.add('active');
    // Cachear token al iniciar para que el dashboard no dependa del SDK
    try {
      const s = await supabase.auth.getSession();
      this._authToken = s?.data?.session?.access_token || SUPABASE_ANON_KEY;
    } catch(e) { this._authToken = SUPABASE_ANON_KEY; }

    // ── Forzar cambio de contraseña si el admin la restauró ──
    if (Auth.currentProfile?.debe_cambiar_password) {
      this._showForzarCambioPassword();
      return; // No mostrar la app hasta que cambie la clave
    }

    this.updateHeader();
    this.buildBottomNav();
    this._alertas = [];
    document.getElementById('bell-btn').addEventListener('click', () => this.showAlertasModal());
    this.loadAlertasBell(); // Cargar alertas en paralelo (no bloquea)
    this.startInactivityTimer(); // Auto-logout tras 30min sin actividad
    this.navigate('dashboard');
  },

  // ── Modal forzar cambio de contraseña ──
  _showForzarCambioPassword() {
    document.getElementById('app-screen').classList.remove('active');
    document.getElementById('login-screen').classList.remove('active');

    // Crear overlay si no existe
    let overlay = document.getElementById('force-password-overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'force-password-overlay';
      overlay.style.cssText = `
        position:fixed; top:0; left:0; right:0; bottom:0; z-index:10000;
        background:var(--bg, #f5f7fa);
        display:flex; align-items:center; justify-content:center;
        padding:24px;
      `;
      document.body.appendChild(overlay);
    }

    overlay.innerHTML = `
      <div style="width:100%; max-width:380px; background:var(--bg-card, #fff); border-radius:16px; padding:28px; box-shadow:0 4px 24px rgba(0,0,0,0.12);">
        <div style="text-align:center; margin-bottom:20px;">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="var(--primary, #1a56db)" stroke-width="1.5" style="margin-bottom:8px;">
            <rect x="3" y="11" width="18" height="11" rx="2"/>
            <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
          </svg>
          <h2 style="font-size:18px; font-weight:700; color:var(--fg, #111);">Cambiar contraseña</h2>
          <p style="font-size:13px; color:var(--fg-secondary, #666); margin-top:4px;">Tu contraseña ha sido restaurada por el administrador. Debes crear una nueva para continuar.</p>
        </div>
        <form id="force-password-form" style="display:flex; flex-direction:column; gap:12px;">
          <div class="form-group">
            <label for="new-pass-1" style="font-size:13px; font-weight:600;">Nueva contraseña</label>
            <input type="password" id="new-pass-1" required minlength="6" placeholder="Mínimo 6 caracteres" style="width:100%;">
          </div>
          <div class="form-group">
            <label for="new-pass-2" style="font-size:13px; font-weight:600;">Repetir contraseña</label>
            <input type="password" id="new-pass-2" required minlength="6" placeholder="Repite la contraseña" style="width:100%;">
          </div>
          <div id="force-pass-error" class="error-msg" hidden></div>
          <button type="submit" class="btn btn-primary" id="force-pass-btn" style="width:100%; justify-content:center; padding:12px;">
            <span class="btn-text">Guardar nueva contraseña</span>
            <span class="btn-spinner" hidden></span>
          </button>
        </form>
      </div>
    `;

    document.getElementById('force-password-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const pass1 = document.getElementById('new-pass-1').value;
      const pass2 = document.getElementById('new-pass-2').value;
      const errEl = document.getElementById('force-pass-error');
      const btn = document.getElementById('force-pass-btn');

      errEl.hidden = true;

      if (pass1 !== pass2) {
        errEl.textContent = 'Las contraseñas no coinciden';
        errEl.hidden = false;
        return;
      }
      if (pass1.length < 6) {
        errEl.textContent = 'La contraseña debe tener al menos 6 caracteres';
        errEl.hidden = false;
        return;
      }
      if (pass1 === '123456') {
        errEl.textContent = 'Elige una contraseña diferente a la genérica';
        errEl.hidden = false;
        return;
      }

      btn.disabled = true;
      btn.querySelector('.btn-text').textContent = 'Guardando...';
      btn.querySelector('.btn-spinner').hidden = false;

      try {
        // Cambiar contraseña via fetch directo (evita Tracking Prevention)
        const authRes = await fetch(SUPABASE_URL + '/auth/v1/user', {
          method: 'PUT',
          headers: {
            'apikey': SUPABASE_ANON_KEY,
            'Authorization': 'Bearer ' + sbToken(),
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ password: pass1 })
        });
        if (!authRes.ok) {
          const authErr = await authRes.json().catch(() => ({}));
          throw new Error(authErr.message || authErr.msg || 'Error al cambiar contraseña');
        }

        // Quitar el flag debe_cambiar_password
        const { error: profileErr } = await sbUpdate('profiles',
          'id=eq.' + Auth.currentProfile.id,
          { debe_cambiar_password: false }
        );
        if (profileErr) console.error('Error quitando flag:', profileErr);

        // Actualizar perfil local
        Auth.currentProfile.debe_cambiar_password = false;

        // Quitar overlay y continuar
        overlay.remove();
        showToast('Contraseña actualizada correctamente');
        this.showApp();
      } catch (err) {
        errEl.textContent = err.message;
        errEl.hidden = false;
      } finally {
        btn.disabled = false;
        btn.querySelector('.btn-text').textContent = 'Guardar nueva contraseña';
        btn.querySelector('.btn-spinner').hidden = true;
      }
    });
  },

  // ====== HEADER ======
  updateHeader() {
    const badge = document.getElementById('user-badge');
    const menuName = document.getElementById('menu-user-name');
    const menuRole = document.getElementById('menu-user-role');

    if (Auth.isAdmin()) {
      badge.textContent = 'Admin';
      badge.className = 'badge badge-admin';
    } else {
      badge.textContent = 'Conductor';
      badge.className = 'badge badge-conductor';
    }

    menuName.textContent = Auth.fullName();
    menuRole.textContent = Auth.currentProfile.rol;
    menuRole.className = `badge badge-small badge-${Auth.currentProfile.rol}`;
  },

  // ====== NAVEGACIÓN ======
  buildBottomNav() {
    const nav = document.getElementById('bottom-nav');
    const isAdmin = Auth.isAdmin();

    const items = [
      { id: 'dashboard', label: 'Inicio', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9,22 9,12 15,12 15,22"/></svg>' },
      { id: 'decas', label: 'DeCA', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14,2 14,8 20,8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>' },
    ];

    if (isAdmin) {
      items.push(
        { id: 'vehiculos', label: 'Flota', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="3" width="15" height="13"/><polygon points="16,8 20,8 23,11 23,16 16,16 16,8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>' },
        { id: 'clientes', label: 'Datos', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="18" rx="2"/><line x1="2" y1="9" x2="22" y2="9"/><line x1="8" y1="3" x2="8" y2="9"/></svg>' },
        { id: 'usuarios', label: 'Equipo', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>' }
      );
    }

    nav.innerHTML = items.map(item => `
      <button class="nav-item ${item.id === this.currentView ? 'active' : ''}" data-view="${item.id}">
        ${item.icon}
        <span>${item.label}</span>
      </button>
    `).join('');

    nav.querySelectorAll('.nav-item').forEach(btn => {
      btn.addEventListener('click', () => this.navigate(btn.dataset.view));
    });
  },

  _navId: 0, // Protección contra navegaciones simultáneas

  async navigate(view) {
    const navId = ++this._navId;
    this.currentView = view;
    const content = document.getElementById('main-content');
    const title = document.getElementById('header-title');
    const backBtn = document.getElementById('back-btn');

    // Cerrar cualquier modal abierto (evita bloqueos)
    closeModal();

    // Actualizar nav activa
    document.querySelectorAll('.nav-item').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.view === view);
    });

    // Botón volver: visible en todas las vistas excepto dashboard
    if (view === 'dashboard') {
      backBtn.hidden = true;
      backBtn.onclick = null;
    } else {
      backBtn.hidden = false;
      backBtn.onclick = () => this.navigate('dashboard');
    }

    // Limpiar contenido antes de cargar la nueva vista
    content.innerHTML = '<div style="display:flex; justify-content:center; padding:40px;"><div class="spinner" style="width:32px; height:32px; border:3px solid var(--border); border-top-color:var(--primary); border-radius:50%; animation:spin 0.8s linear infinite;"></div></div>';

    try {
      switch (view) {
        case 'dashboard':
          title.textContent = 'Dashboard';
          await this.renderDashboard(content);
          break;
        case 'decas':
          title.textContent = Auth.isAdmin() ? 'DeCA' : 'Mis DeCA';
          await Decas.render(content);
          break;
        case 'vehiculos':
          title.textContent = 'Flota';
          await Flota.render(content);
          break;
        case 'clientes':
          title.textContent = 'Clientes y Mercancías';
          await Clientes.render(content);
          break;
        case 'usuarios':
          title.textContent = 'Equipo';
          await Usuarios.render(content);
          break;
        default:
          title.textContent = 'Dashboard';
          await this.renderDashboard(content);
      }
    } catch (err) {
      if (navId !== this._navId) return;
      console.error('Error navegando a', view, err);
      content.innerHTML = `
        <div class="empty-state">
          <p style="color:var(--danger);">Error al cargar la vista</p>
          <p style="font-size:12px; color:var(--gray-400); margin-top:4px;">${err.message || ''}</p>
          <button class="btn btn-primary btn-sm" onclick="App.navigate('${view}')" style="margin-top:12px;">Reintentar</button>
        </div>
      `;
    }

    // Si otra navegación empezó mientras esta cargaba, no tocar nada
    if (navId !== this._navId) return;
  },

  // Navegar a sub-vista con botón volver
  navigateDetail(title, renderFn) {
    const content = document.getElementById('main-content');
    const headerTitle = document.getElementById('header-title');
    const backBtn = document.getElementById('back-btn');
    const prevView = this.currentView;

    headerTitle.textContent = title;
    backBtn.hidden = false;
    backBtn.onclick = () => this.navigate(prevView);

    renderFn(content);
  },

  // ====== DASHBOARD ======
  async renderDashboard(container) {
    const isAdmin = Auth.isAdmin();
    const greeting = this.getGreeting();

    const dateStr = new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });

    container.innerHTML = `
      <div class="greeting">
        <h3>${greeting} ${esc(Auth.currentProfile.nombre)}</h3>
        <p>${dateStr.charAt(0).toUpperCase() + dateStr.slice(1)}</p>
      </div>
      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-icon" style="background:var(--primary-soft); color:var(--primary);">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14,2 14,8 20,8"/></svg>
          </div>
          <div class="stat-value" id="stat-activas">-</div>
          <div class="stat-label">DeCA activas</div>
        </div>
        <div class="stat-card">
          <div class="stat-icon" style="background:#dcfce7; color:#16a34a;">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22,4 12,14.01 9,11.01"/></svg>
          </div>
          <div class="stat-value" id="stat-finalizadas">-</div>
          <div class="stat-label">Finalizadas</div>
        </div>
        ${isAdmin ? `
        <div class="stat-card">
          <div class="stat-icon" style="background:#fef3c7; color:#d97706;">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>
          </div>
          <div class="stat-value" id="stat-conductores">-</div>
          <div class="stat-label">Conductores</div>
        </div>
        <div class="stat-card">
          <div class="stat-icon" style="background:#fee2e2; color:#dc2626;">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="3" width="15" height="13"/><polygon points="16,8 20,8 23,11 23,16 16,16 16,8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>
          </div>
          <div class="stat-value" id="stat-vehiculos">-</div>
          <div class="stat-label">Vehículos</div>
        </div>
        ` : `
        <div class="stat-card">
          <div class="stat-icon" style="background:#fef3c7; color:#d97706;">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
          </div>
          <div class="stat-value" id="stat-mes">-</div>
          <div class="stat-label">Este mes</div>
        </div>
        <div class="stat-card">
          <div class="stat-icon" style="background:#fee2e2; color:#dc2626;">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          </div>
          <div class="stat-value" id="stat-modificadas">-</div>
          <div class="stat-label">Modificadas</div>
        </div>
        `}
      </div>
      <div class="section-header">
        <h3>Últimas DeCA</h3>
      </div>
      <div id="dashboard-ultimas-deca">
        <div class="skeleton" style="height:60px; margin-bottom:8px; border-radius:10px;"></div>
        <div class="skeleton" style="height:60px; margin-bottom:8px; border-radius:10px;"></div>
      </div>
      ${isAdmin ? `
      <button class="btn btn-secondary" style="width:100%; margin-top:12px; justify-content:center;" onclick="App.showEstadisticas()">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 20V10M12 20V4M6 20v-6"/></svg>
        Ver estadísticas
      </button>
      ` : ''}
    `;

    // Cargar stats reales (con await para que navigate espere)
    await this.loadDashboardStats(isAdmin);
  },

  async loadDashboardStats(isAdmin) {
    try {
      // Token cacheado para no depender del SDK (se bloquea en visitas sucesivas)
      if (!this._authToken) {
        try {
          const s = await supabase.auth.getSession();
          this._authToken = s?.data?.session?.access_token || SUPABASE_ANON_KEY;
        } catch(e) { this._authToken = SUPABASE_ANON_KEY; }
      }
      const token = this._authToken;
      const base = SUPABASE_URL + '/rest/v1';

      const dashFetch = async (url) => {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 6000);
        try {
          const res = await fetch(base + url, {
            headers: {
              'apikey': SUPABASE_ANON_KEY,
              'Authorization': 'Bearer ' + token
            },
            signal: ctrl.signal
          });
          clearTimeout(timer);
          return await res.json();
        } catch (e) {
          clearTimeout(timer);
          return null;
        }
      };

      if (isAdmin) {
        const allDecas = await dashFetch('/decas?select=id,estado,created_at,referencia,origen,destino,fecha_transporte,matricula_vehiculo,nombre_conductor,version&order=created_at.desc') || [];

        const activas = allDecas.filter(d => d.estado === 'activo').length;
        const finalizadas = allDecas.filter(d => d.estado === 'finalizado').length;
        const ultimas = allDecas.slice(0, 5);

        const profiles = await dashFetch('/profiles?select=id&activo=eq.true') || [];
        const vehiculos = await dashFetch('/vehiculos?select=id&activo=eq.true') || [];

        const el = document.getElementById('stat-activas');
        if (!el) return;
        el.textContent = activas;
        document.getElementById('stat-finalizadas').textContent = finalizadas;
        document.getElementById('stat-conductores').textContent = profiles.length;
        document.getElementById('stat-vehiculos').textContent = vehiculos.length;
        this.renderUltimasDeCA(ultimas);

      } else {
        const pid = Auth.currentProfile.id;
        const now = new Date();
        const firstOfMonth = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-01`;

        const allDecas = await dashFetch('/decas?select=id,estado,fecha_transporte,created_at,referencia,origen,destino,matricula_vehiculo,nombre_conductor,version&conductor_id=eq.' + pid + '&order=created_at.desc') || [];

        const activas = allDecas.filter(d => d.estado === 'activo').length;
        const finalizadas = allDecas.filter(d => d.estado === 'finalizado').length;
        const mes = allDecas.filter(d => d.fecha_transporte && d.fecha_transporte >= firstOfMonth).length;
        const modificadas = allDecas.filter(d => d.estado === 'modificado').length;
        const ultimas = allDecas.slice(0, 5);

        const el = document.getElementById('stat-activas');
        if (!el) return;
        el.textContent = activas;
        document.getElementById('stat-finalizadas').textContent = finalizadas;
        document.getElementById('stat-mes').textContent = mes;
        document.getElementById('stat-modificadas').textContent = modificadas;
        this.renderUltimasDeCA(ultimas);
      }
    } catch (err) {
      console.error('[DASH] Error:', err);
    }
  },

  renderUltimasDeCA(decas) {
    const container = document.getElementById('dashboard-ultimas-deca');
    if (!container) return;

    if (decas.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
            <polyline points="14,2 14,8 20,8"/>
          </svg>
          <p>Aún no hay DeCA creadas</p>
        </div>
      `;
      return;
    }

    container.innerHTML = decas.map(d => {
      const dotColor = {
        activo: 'var(--primary)', finalizado: '#16a34a', modificado: '#d97706', anulado: '#dc2626',
      }[d.estado] || 'var(--primary)';
      const estadoLabel = {
        activo: 'Activa', finalizado: 'Finalizada', modificado: 'Modificada', anulado: 'Anulada',
      }[d.estado] || d.estado;
      const fecha = d.fecha_transporte
        ? new Date(d.fecha_transporte).toLocaleDateString('es-ES', { day: '2-digit', month: 'short' })
        : '—';

      return `
        <div class="deca-item" style="cursor:pointer;" onclick="App.navigate('decas')">
          <span class="deca-ref">${esc(d.referencia) || '—'}</span>
          <div class="deca-info">
            <strong>${esc(d.origen) || '?'} → ${esc(d.destino) || '?'}</strong>
            <span>${fecha} · ${esc(d.nombre_conductor)}</span>
          </div>
          <span class="deca-status" style="color:${dotColor};" title="${esc(estadoLabel)}">●</span>
        </div>
      `;
    }).join('');
  },

  // ====== ESTADÍSTICAS DETALLADAS ======
  showEstadisticas() {
    App.navigateDetail('Estadísticas', async (container) => {
      container.innerHTML = '<div style="display:flex; justify-content:center; padding:40px;"><div class="spinner" style="width:32px; height:32px; border:3px solid var(--border); border-top-color:var(--primary); border-radius:50%; animation:spin 0.8s linear infinite;"></div></div>';

      try {
        const { data: allDecas } = await sbSelect('decas', 'select=id,estado,created_at,fecha_transporte,nombre_conductor,conductor_id,origen,destino,nombre_cargador&order=created_at.desc');
        const decas = allDecas || [];
        const total = decas.length;

        // === 1. Distribución por estado ===
        const estados = { activo: 0, modificado: 0, finalizado: 0, anulado: 0 };
        decas.forEach(d => { if (estados[d.estado] !== undefined) estados[d.estado]++; });

        const estadoColors = { activo: 'var(--primary)', modificado: '#d97706', finalizado: '#16a34a', anulado: '#dc2626' };
        const estadoLabels = { activo: 'Activas', modificado: 'Modificadas', finalizado: 'Finalizadas', anulado: 'Anuladas' };

        let estadoHTML = '<div style="display:flex; flex-direction:column; gap:8px;">';
        for (const [key, count] of Object.entries(estados)) {
          const pct = total > 0 ? (count / total * 100) : 0;
          estadoHTML += `
            <div>
              <div style="display:flex; justify-content:space-between; font-size:12px; margin-bottom:3px;">
                <span style="font-weight:500; color:var(--fg-secondary);">${estadoLabels[key]}</span>
                <span style="color:var(--fg-muted);">${count} (${pct.toFixed(0)}%)</span>
              </div>
              <div style="height:8px; background:var(--bg); border-radius:4px; overflow:hidden;">
                <div style="height:100%; width:${pct}%; background:${estadoColors[key]}; border-radius:4px; transition:width 0.5s;"></div>
              </div>
            </div>`;
        }
        estadoHTML += '</div>';

        // === 2. DeCA por mes (últimos 6 meses) ===
        const meses = {};
        const now = new Date();
        for (let i = 5; i >= 0; i--) {
          const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
          const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
          meses[key] = 0;
        }
        decas.forEach(d => {
          if (!d.created_at) return;
          const dt = new Date(d.created_at);
          const key = `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}`;
          if (meses[key] !== undefined) meses[key]++;
        });

        const maxMes = Math.max(...Object.values(meses), 1);
        const mesesLabels = { '01':'Ene','02':'Feb','03':'Mar','04':'Abr','05':'May','06':'Jun','07':'Jul','08':'Ago','09':'Sep','10':'Oct','11':'Nov','12':'Dic' };
        let mesHTML = '<div style="display:flex; align-items:flex-end; gap:6px; height:120px; padding-top:8px;">';
        for (const [key, count] of Object.entries(meses)) {
          const pct = (count / maxMes * 100);
          const mesLabel = mesesLabels[key.split('-')[1]] || key;
          const isCurrentMonth = key === `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
          mesHTML += `
            <div style="flex:1; display:flex; flex-direction:column; align-items:center; gap:4px;">
              <span style="font-size:11px; font-weight:600; color:var(--fg-secondary);">${count}</span>
              <div style="width:100%; height:${Math.max(pct, 4)}%; background:${isCurrentMonth ? 'var(--primary)' : 'var(--primary-soft)'}; border-radius:4px 4px 0 0; min-height:4px; transition:height 0.5s;"></div>
              <span style="font-size:10px; color:var(--fg-muted); font-weight:${isCurrentMonth ? '700' : '500'};">${mesLabel}</span>
            </div>`;
        }
        mesHTML += '</div>';

        // === 3. Top conductores ===
        const conductores = {};
        decas.forEach(d => {
          if (!d.nombre_conductor) return;
          conductores[d.nombre_conductor] = (conductores[d.nombre_conductor] || 0) + 1;
        });
        const topConductores = Object.entries(conductores).sort((a, b) => b[1] - a[1]).slice(0, 5);
        const maxCond = topConductores.length > 0 ? topConductores[0][1] : 1;

        let condHTML = '';
        if (topConductores.length === 0) {
          condHTML = '<p style="font-size:13px; color:var(--fg-muted); text-align:center;">Sin datos</p>';
        } else {
          condHTML = '<div style="display:flex; flex-direction:column; gap:8px;">';
          topConductores.forEach(([nombre, count], i) => {
            const pct = (count / maxCond * 100);
            condHTML += `
              <div>
                <div style="display:flex; justify-content:space-between; font-size:12px; margin-bottom:3px;">
                  <span style="font-weight:500; color:var(--fg-secondary);">${i+1}. ${esc(nombre)}</span>
                  <span style="color:var(--fg-muted);">${count} DeCA</span>
                </div>
                <div style="height:6px; background:var(--bg); border-radius:3px; overflow:hidden;">
                  <div style="height:100%; width:${pct}%; background:var(--primary); border-radius:3px; opacity:${1 - i * 0.15};"></div>
                </div>
              </div>`;
          });
          condHTML += '</div>';
        }

        // === 4. Top rutas ===
        const rutas = {};
        decas.forEach(d => {
          if (!d.origen || !d.destino) return;
          const ruta = `${d.origen} → ${d.destino}`;
          rutas[ruta] = (rutas[ruta] || 0) + 1;
        });
        const topRutas = Object.entries(rutas).sort((a, b) => b[1] - a[1]).slice(0, 5);
        const maxRuta = topRutas.length > 0 ? topRutas[0][1] : 1;

        let rutaHTML = '';
        if (topRutas.length === 0) {
          rutaHTML = '<p style="font-size:13px; color:var(--fg-muted); text-align:center;">Sin datos</p>';
        } else {
          rutaHTML = '<div style="display:flex; flex-direction:column; gap:8px;">';
          topRutas.forEach(([ruta, count], i) => {
            const pct = (count / maxRuta * 100);
            rutaHTML += `
              <div>
                <div style="display:flex; justify-content:space-between; font-size:12px; margin-bottom:3px;">
                  <span style="font-weight:500; color:var(--fg-secondary); flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${i+1}. ${esc(ruta)}</span>
                  <span style="color:var(--fg-muted); flex-shrink:0; margin-left:8px;">${count}</span>
                </div>
                <div style="height:6px; background:var(--bg); border-radius:3px; overflow:hidden;">
                  <div style="height:100%; width:${pct}%; background:#7c3aed; border-radius:3px; opacity:${1 - i * 0.15};"></div>
                </div>
              </div>`;
          });
          rutaHTML += '</div>';
        }

        // === 5. Top cargadores ===
        const cargadores = {};
        decas.forEach(d => {
          if (!d.nombre_cargador) return;
          cargadores[d.nombre_cargador] = (cargadores[d.nombre_cargador] || 0) + 1;
        });
        const topCargadores = Object.entries(cargadores).sort((a, b) => b[1] - a[1]).slice(0, 5);
        const maxCarg = topCargadores.length > 0 ? topCargadores[0][1] : 1;

        let cargHTML = '';
        if (topCargadores.length === 0) {
          cargHTML = '<p style="font-size:13px; color:var(--fg-muted); text-align:center;">Sin datos</p>';
        } else {
          cargHTML = '<div style="display:flex; flex-direction:column; gap:8px;">';
          topCargadores.forEach(([nombre, count], i) => {
            const pct = (count / maxCarg * 100);
            cargHTML += `
              <div>
                <div style="display:flex; justify-content:space-between; font-size:12px; margin-bottom:3px;">
                  <span style="font-weight:500; color:var(--fg-secondary);">${i+1}. ${esc(nombre)}</span>
                  <span style="color:var(--fg-muted);">${count}</span>
                </div>
                <div style="height:6px; background:var(--bg); border-radius:3px; overflow:hidden;">
                  <div style="height:100%; width:${pct}%; background:#059669; border-radius:3px; opacity:${1 - i * 0.15};"></div>
                </div>
              </div>`;
          });
          cargHTML += '</div>';
        }

        // Render
        container.innerHTML = `
          <div style="display:flex; flex-direction:column; gap:20px; padding-bottom:24px;">
            <div style="text-align:center; padding:4px 0;">
              <div style="font-size:36px; font-weight:700; color:var(--fg); font-variant-numeric:tabular-nums;">${total}</div>
              <div style="font-size:12px; color:var(--fg-muted); text-transform:uppercase; letter-spacing:0.06em; font-weight:600;">DeCA totales</div>
            </div>

            <div style="background:var(--bg-card); border:1px solid var(--border); border-radius:12px; padding:16px;">
              <h4 style="font-size:13px; font-weight:600; color:var(--fg); margin-bottom:12px;">Distribución por estado</h4>
              ${estadoHTML}
            </div>

            <div style="background:var(--bg-card); border:1px solid var(--border); border-radius:12px; padding:16px;">
              <h4 style="font-size:13px; font-weight:600; color:var(--fg); margin-bottom:12px;">DeCA por mes</h4>
              ${mesHTML}
            </div>

            <div style="background:var(--bg-card); border:1px solid var(--border); border-radius:12px; padding:16px;">
              <h4 style="font-size:13px; font-weight:600; color:var(--fg); margin-bottom:12px;">Top conductores</h4>
              ${condHTML}
            </div>

            <div style="background:var(--bg-card); border:1px solid var(--border); border-radius:12px; padding:16px;">
              <h4 style="font-size:13px; font-weight:600; color:var(--fg); margin-bottom:12px;">Top rutas</h4>
              ${rutaHTML}
            </div>

            <div style="background:var(--bg-card); border:1px solid var(--border); border-radius:12px; padding:16px;">
              <h4 style="font-size:13px; font-weight:600; color:var(--fg); margin-bottom:12px;">Top cargadores</h4>
              ${cargHTML}
            </div>
          </div>
        `;

      } catch (err) {
        console.error('[STATS] Error:', err);
        container.innerHTML = `
          <div class="empty-state">
            <p style="color:var(--danger);">Error cargando estadísticas</p>
            <p style="font-size:12px; color:var(--fg-muted);">${err.message || ''}</p>
          </div>`;
      }
    });
  },

  // ====== CAMPANITA DE ALERTAS ======
  async loadAlertasBell() {
    try {
      if (!this._authToken) {
        try {
          const s = await supabase.auth.getSession();
          this._authToken = s?.data?.session?.access_token || SUPABASE_ANON_KEY;
        } catch(e) { this._authToken = SUPABASE_ANON_KEY; }
      }
      const token = this._authToken;
      const base = SUPABASE_URL + '/rest/v1';
      const hdr = { 'apikey': SUPABASE_ANON_KEY, 'Authorization': 'Bearer ' + token };
      const qFetch = async (url) => { try { const r = await fetch(base + url, { headers: hdr }); return await r.json(); } catch(e) { return []; } };

      const hoy = new Date(); hoy.setHours(0,0,0,0);
      const diasHasta = (f) => { if (!f) return null; return Math.ceil((new Date(f+'T00:00:00') - hoy) / 86400000); };
      const alertas = [];

      if (Auth.isAdmin()) {
        const vehiculos = await qFetch('/vehiculos?select=id,matricula,fecha_itv,fecha_seguro,fecha_tarjeta_transporte&activo=eq.true') || [];
        const remolques = await qFetch('/remolques?select=id,matricula,fecha_itv,fecha_seguro&activo=eq.true') || [];
        const profiles  = await qFetch('/profiles?select=id,nombre,apellidos,rol,fecha_cap,fecha_carnet&activo=eq.true') || [];

        (vehiculos).forEach(v => {
          [{campo:'fecha_itv',label:'ITV'},{campo:'fecha_seguro',label:'Seguro'},{campo:'fecha_tarjeta_transporte',label:'Tarjeta transp.'}].forEach(c => {
            const dias = diasHasta(v[c.campo]);
            if (dias !== null && dias <= 30) alertas.push({ tipo:'Vehículo', nombre:v.matricula, doc:c.label, dias, fecha:v[c.campo] });
          });
        });
        (remolques).forEach(r => {
          [{campo:'fecha_itv',label:'ITV'},{campo:'fecha_seguro',label:'Seguro'}].forEach(c => {
            const dias = diasHasta(r[c.campo]);
            if (dias !== null && dias <= 30) alertas.push({ tipo:'Remolque', nombre:r.matricula, doc:c.label, dias, fecha:r[c.campo] });
          });
        });
        (profiles).filter(p => p.rol === 'conductor').forEach(p => {
          [{campo:'fecha_cap',label:'CAP'},{campo:'fecha_carnet',label:'Carnet'}].forEach(c => {
            const dias = diasHasta(p[c.campo]);
            if (dias !== null && dias <= 30) alertas.push({ tipo:'Conductor', nombre:`${p.nombre} ${p.apellidos}`, doc:c.label, dias, fecha:p[c.campo] });
          });
        });
      } else {
        // Conductor: solo sus propias alertas
        const p = Auth.currentProfile;
        [{campo:'fecha_cap',label:'CAP'},{campo:'fecha_carnet',label:'Carnet de conducir'}].forEach(c => {
          const dias = diasHasta(p[c.campo]);
          if (dias !== null && dias <= 30) alertas.push({ tipo:'Tu documento', nombre:`${p.nombre} ${p.apellidos}`, doc:c.label, dias, fecha:p[c.campo] });
        });
      }

      alertas.sort((a, b) => a.dias - b.dias);
      this._alertas = alertas;
      this.updateBellBadge();
    } catch(e) {
      console.error('[BELL] Error:', e);
    }
  },

  updateBellBadge() {
    const badge = document.getElementById('bell-count');
    if (!badge) return;
    const count = this._alertas.length;
    if (count > 0) {
      badge.textContent = count > 99 ? '99+' : count;
      badge.style.display = '';
    } else {
      badge.style.display = 'none';
    }
  },

  showAlertasModal() {
    const alertas = this._alertas || [];
    const alertColor = (d) => d <= 7 ? '#dc2626' : '#d97706';
    const alertBg    = (d) => d <= 7 ? '#fee2e2' : '#fef3c7';

    if (alertas.length === 0) {
      showModal('🔔 Alertas', `
        <div class="empty-state" style="padding:24px 0;">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="color:var(--fg-muted);">
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>
          </svg>
          <p style="margin-top:8px; color:var(--fg-secondary);">Todo en orden, sin caducidades próximas</p>
        </div>
      `, '<button class="btn btn-secondary" onclick="closeModal()">Cerrar</button>');
      return;
    }

    const listHTML = alertas.map(a => {
      const color = alertColor(a.dias);
      const bg    = alertBg(a.dias);
      const label = a.dias < 0 ? 'CADUCADO' : a.dias === 0 ? 'HOY' : `${a.dias}d`;
      const fecha = new Date(a.fecha + 'T00:00:00').toLocaleDateString('es-ES');
      return `
        <div style="display:flex; align-items:center; gap:10px; padding:10px 12px; background:var(--bg-card); border-radius:10px; border:1px solid var(--border-light); margin-bottom:6px;">
          <span style="background:${bg}; color:${color}; font-weight:700; font-size:11px; padding:3px 8px; border-radius:6px; white-space:nowrap;">${label}</span>
          <div style="flex:1; min-width:0;">
            <div style="font-weight:600; font-size:14px; color:var(--fg);">${esc(a.nombre)}</div>
            <div style="font-size:12px; color:var(--fg-secondary);">${esc(a.tipo)} · ${esc(a.doc)} · ${fecha}</div>
          </div>
        </div>
      `;
    }).join('');

    showModal('🔔 Alertas de caducidad', `
      <div style="max-height:60vh; overflow-y:auto;">${listHTML}</div>
    `, '<button class="btn btn-secondary" onclick="closeModal()">Cerrar</button>');
  },

  getGreeting() {
    const h = new Date().getHours();
    if (h < 12) return 'Buenos días,';
    if (h < 20) return 'Buenas tardes,';
    return 'Buenas noches,';
  },

  // ====== PLACEHOLDERS (se construyen en chunks posteriores) ======
  renderDecasPlaceholder(container) {
    container.innerHTML = `
      <div class="empty-state">
        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
          <polyline points="14,2 14,8 20,8"/>
        </svg>
        <p>Gestión de DeCA</p>
        <p style="font-size:12px; margin-top:8px; color: var(--gray-400);">Se habilitará en el chunk 3</p>
      </div>
    `;
  },

  renderVehiculosPlaceholder(container) {
    container.innerHTML = `
      <div class="empty-state">
        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
          <rect x="1" y="3" width="15" height="13"/>
          <polygon points="16,8 20,8 23,11 23,16 16,16 16,8"/>
          <circle cx="5.5" cy="18.5" r="2.5"/>
          <circle cx="18.5" cy="18.5" r="2.5"/>
        </svg>
        <p>Gestión de flota</p>
        <p style="font-size:12px; margin-top:8px; color: var(--gray-400);">Se habilitará en el chunk 2</p>
      </div>
    `;
  },

  // ====== LOGIN FORM ======
  bindLoginForm() {
    const form = document.getElementById('login-form');
    const btn = document.getElementById('login-btn');
    const error = document.getElementById('login-error');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      let input = document.getElementById('login-email').value.trim();
      const password = document.getElementById('login-password').value;

      error.hidden = true;
      btn.disabled = true;
      btn.querySelector('.btn-text').textContent = 'Entrando...';
      btn.querySelector('.btn-spinner').hidden = false;

      try {
        // Si no tiene @, es un username → buscar el email real
        let email = input;
        if (!input.includes('@')) {
          email = await Auth.resolveUsername(input);
          if (!email) throw new Error('Usuario no encontrado');
        }
        await Auth.login(email, password);
        // onAuthStateChange se encarga del resto
      } catch (err) {
        error.textContent = err.message;
        error.hidden = false;
      } finally {
        btn.disabled = false;
        btn.querySelector('.btn-text').textContent = 'Iniciar sesión';
        btn.querySelector('.btn-spinner').hidden = true;
      }
    });

    // "¿Olvidaste tu contraseña?"
    document.getElementById('forgot-password-link')?.addEventListener('click', async (e) => {
      e.preventDefault();
      let input = document.getElementById('login-email').value.trim();
      if (!input) {
        error.textContent = 'Escribe tu usuario o email primero';
        error.hidden = false;
        return;
      }

      // Si es username, resolver a email
      let email = input;
      if (!input.includes('@')) {
        try {
          email = await Auth.resolveUsername(input);
          if (!email) { error.textContent = 'Usuario no encontrado'; error.hidden = false; return; }
        } catch (err) {
          error.textContent = 'Error buscando usuario'; error.hidden = false; return;
        }
      }

      try {
        await Auth.forgotPassword(email);
        error.hidden = true;
        showToast('Se ha enviado un email para restablecer la contraseña', 'success');
      } catch (err) {
        error.textContent = err.message;
        error.hidden = false;
      }
    });

    // Toggle password visibility
    document.querySelector('.toggle-password')?.addEventListener('click', function() {
      const input = document.getElementById('login-password');
      const isPassword = input.type === 'password';
      input.type = isPassword ? 'text' : 'password';
      this.innerHTML = isPassword
        ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>'
        : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
    });
  },

  // ====== TEMPORIZADOR DE INACTIVIDAD ======
  _touchActivity() {
    const now = Date.now();
    this._lastActivity = now;
    try { localStorage.setItem('deca_last_activity', String(now)); } catch(e) {}
  },

  // Comprobar si la sesión expiró por inactividad (al abrir la app o volver del 2º plano)
  checkInactivityExpired() {
    try {
      const last = parseInt(localStorage.getItem('deca_last_activity'), 10);
      if (last && (Date.now() - last) >= this.INACTIVITY_TIMEOUT) {
        return true;
      }
    } catch(e) {}
    return false;
  },

  startInactivityTimer() {
    this.stopInactivityTimer();
    this._touchActivity();

    // Eventos que resetean el temporizador
    const resetEvents = ['click', 'touchstart', 'keydown', 'scroll'];
    this._inactivityHandler = () => {
      this._touchActivity();
      clearTimeout(this._inactivityTimer);
      this._inactivityTimer = setTimeout(() => this._onInactive(), this.INACTIVITY_TIMEOUT);
    };

    resetEvents.forEach(evt => document.addEventListener(evt, this._inactivityHandler, { passive: true }));

    // Detectar cuando la app vuelve del segundo plano
    this._visibilityHandler = () => {
      if (document.visibilityState === 'visible') {
        if (this.checkInactivityExpired()) {
          this._onInactive();
        } else {
          // Reiniciar temporizador con el tiempo restante
          const last = this._lastActivity || Date.now();
          const remaining = this.INACTIVITY_TIMEOUT - (Date.now() - last);
          clearTimeout(this._inactivityTimer);
          this._inactivityTimer = setTimeout(() => this._onInactive(), Math.max(remaining, 1000));
        }
      }
    };
    document.addEventListener('visibilitychange', this._visibilityHandler);

    // Arrancar el temporizador
    this._inactivityTimer = setTimeout(() => this._onInactive(), this.INACTIVITY_TIMEOUT);
  },

  stopInactivityTimer() {
    clearTimeout(this._inactivityTimer);
    this._inactivityTimer = null;
    if (this._inactivityHandler) {
      ['click', 'touchstart', 'keydown', 'scroll'].forEach(evt =>
        document.removeEventListener(evt, this._inactivityHandler)
      );
      this._inactivityHandler = null;
    }
    if (this._visibilityHandler) {
      document.removeEventListener('visibilitychange', this._visibilityHandler);
      this._visibilityHandler = null;
    }
  },

  _onInactive() {
    this.stopInactivityTimer();
    try { localStorage.removeItem('deca_last_activity'); } catch(e) {}
    Auth.logout();
    showToast('Sesión cerrada por inactividad', 'info');
  },

  // ====== MENÚ ======
  bindMenuToggle() {
    const menuBtn = document.getElementById('menu-btn');
    const menu = document.getElementById('dropdown-menu');

    menuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      menu.hidden = !menu.hidden;
    });

    document.addEventListener('click', () => {
      menu.hidden = true;
    });

    menu.addEventListener('click', (e) => {
      const item = e.target.closest('[data-action]');
      if (!item) return;
      menu.hidden = true;

      switch (item.dataset.action) {
        case 'logout':
          Auth.logout();
          break;
      }
    });
  }
};

// ====== UTILIDADES GLOBALES ======
function showToast(message, type = 'success') {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className = `toast toast-${type}`;
  toast.hidden = false;
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => { toast.hidden = true; }, 3000);
}

function showModal(title, bodyHTML, footerHTML = '') {
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').innerHTML = bodyHTML;
  document.getElementById('modal-footer').innerHTML = footerHTML;
  document.getElementById('modal-overlay').hidden = false;
}

function closeModal() {
  document.getElementById('modal-overlay').hidden = true;
  // También cerrar el overlay QR a pantalla completa si existe
  const qrOverlay = document.getElementById('qr-fullscreen');
  if (qrOverlay) qrOverlay.remove();
}

// Cerrar modal con click en overlay o botón X
document.getElementById('modal-overlay')?.addEventListener('click', (e) => {
  if (e.target === e.currentTarget) closeModal();
});
document.querySelector('.modal-close')?.addEventListener('click', closeModal);

// Confirmar acción con modal
function confirmAction(message, onConfirm) {
  showModal('Confirmar', `<p class="confirm-text">${message}</p>`, `
    <button class="btn btn-secondary" onclick="closeModal()">Cancelar</button>
    <button class="btn btn-danger" id="confirm-action-btn">Confirmar</button>
  `);
  document.getElementById('confirm-action-btn').addEventListener('click', () => {
    closeModal();
    onConfirm();
  });
}

// Iniciar app cuando el DOM esté listo
document.addEventListener('DOMContentLoaded', () => App.start());
