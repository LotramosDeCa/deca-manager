// ============================================================
// DeCA Manager — Gestión de Clientes y Mercancías
// Solo Admin
// ============================================================

const Clientes = {
  list: [],
  searchQuery: '',
  activeTab: 'clientes', // 'clientes' | 'mercancias'
  mercanciasList: [],
  mercanciasSearch: '',

  // ====== RENDERIZAR VISTA PRINCIPAL CON PESTAÑAS ======
  async render(container) {
    if (!Auth.isAdmin()) {
      container.innerHTML = '<div class="empty-state"><p>No tienes acceso a esta sección</p></div>';
      return;
    }

    container.innerHTML = `
      <div style="display:flex; gap:0; border-bottom:2px solid var(--border); margin-bottom:16px;">
        <button class="tab-btn ${this.activeTab === 'clientes' ? 'tab-active' : ''}" data-tab="clientes"
          style="flex:1; padding:10px 0; font-size:14px; font-weight:600; background:none; border:none; cursor:pointer; color:${this.activeTab === 'clientes' ? 'var(--primary)' : 'var(--fg-secondary)'}; border-bottom:2px solid ${this.activeTab === 'clientes' ? 'var(--primary)' : 'transparent'}; margin-bottom:-2px; transition:all .2s;">
          Clientes
        </button>
        <button class="tab-btn ${this.activeTab === 'mercancias' ? 'tab-active' : ''}" data-tab="mercancias"
          style="flex:1; padding:10px 0; font-size:14px; font-weight:600; background:none; border:none; cursor:pointer; color:${this.activeTab === 'mercancias' ? 'var(--primary)' : 'var(--fg-secondary)'}; border-bottom:2px solid ${this.activeTab === 'mercancias' ? 'var(--primary)' : 'transparent'}; margin-bottom:-2px; transition:all .2s;">
          Mercancías
        </button>
      </div>
      <div id="tab-content"></div>
    `;

    container.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.activeTab = btn.dataset.tab;
        this.render(container);
      });
    });

    const tabContent = document.getElementById('tab-content');
    if (this.activeTab === 'clientes') {
      await this._renderClientes(tabContent);
    } else {
      await this._renderMercancias(tabContent);
    }
  },

  // ============================================================
  // PESTAÑA CLIENTES
  // ============================================================

  async _renderClientes(container) {
    container.innerHTML = `
      <div class="section-header">
        <div class="search-inline">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input type="text" id="clientes-search" placeholder="Buscar nombre, NIF..." style="border:none; outline:none; font-size:14px; background:transparent; flex:1;" value="${esc(this.searchQuery)}">
        </div>
        <button class="btn btn-primary btn-sm" id="btn-add-cliente">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          Nuevo
        </button>
      </div>
      <div id="clientes-list" class="card-list">
        <div class="skeleton" style="height: 72px; margin-bottom: 8px;"></div>
        <div class="skeleton" style="height: 72px; margin-bottom: 8px;"></div>
        <div class="skeleton" style="height: 72px;"></div>
      </div>
    `;

    // Bind search
    document.getElementById('clientes-search').addEventListener('input', (e) => {
      this.searchQuery = e.target.value.trim().toLowerCase();
      this.renderList();
    });

    // Bind add button
    document.getElementById('btn-add-cliente').addEventListener('click', () => this.showForm());

    // Load data
    await this.loadClientes();
  },

  // ====== CARGAR DATOS ======
  async loadClientes() {
    const { data, error } = await sbSelect('clientes', 'select=*&order=nombre.asc');

    if (error) {
      showToast('Error cargando clientes', 'error');
      console.error(error);
      return;
    }
    this.list = data || [];
    this.renderList();
  },

  // ====== RENDERIZAR LISTA ======
  renderList() {
    const container = document.getElementById('clientes-list');
    if (!container) return;

    // Filtrar por búsqueda
    const filtered = this.searchQuery
      ? this.list.filter(c =>
          c.nombre.toLowerCase().includes(this.searchQuery) ||
          (c.nif || '').toLowerCase().includes(this.searchQuery) ||
          (c.poblacion || '').toLowerCase().includes(this.searchQuery)
        )
      : this.list;

    if (filtered.length === 0) {
      const emptyMsg = this.searchQuery
        ? 'No se encontraron resultados'
        : 'No hay clientes registrados';

      container.innerHTML = `
        <div class="empty-state">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
            <circle cx="12" cy="7" r="4"/>
          </svg>
          <p>${emptyMsg}</p>
        </div>
      `;
      return;
    }

    container.innerHTML = filtered.map(c => {
      return `
        <div class="user-card" data-id="${c.id}">
          <div class="user-avatar" style="background:var(--primary-soft); color:var(--primary);">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="3" width="20" height="18" rx="2"/><line x1="2" y1="9" x2="22" y2="9"/><line x1="8" y1="3" x2="8" y2="9"/></svg>
          </div>
          <div style="flex:1; min-width:0;">
            <div style="font-weight:600; color:var(--fg);">${esc(c.nombre)}</div>
            <div style="font-size:13px; color:var(--fg-secondary);">${esc(c.nif) || 'Sin NIF'}${c.poblacion ? ' · ' + esc(c.poblacion) : ''}</div>
          </div>
          <span class="badge badge-${c.activo ? 'activo' : 'inactivo'}">${c.activo ? 'Activo' : 'Inactivo'}</span>
        </div>
      `;
    }).join('');

    container.querySelectorAll('.user-card').forEach(card => {
      card.addEventListener('click', () => {
        const c = this.list.find(x => x.id === card.dataset.id);
        if (c) this.showDetail(c);
      });
    });
  },

  // ====== DETALLE ======
  showDetail(c) {
    const statusBadge = c.activo
      ? '<span class="badge badge-activo">Activo</span>'
      : '<span class="badge badge-inactivo">Inactivo</span>';

    showModal(esc(c.nombre), `
      <div style="display:flex; flex-direction:column; gap:16px;">
        <div style="display:flex; align-items:center; gap:12px;">
          <div class="list-card-icon" style="width:56px;height:56px;font-size:24px;">
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="var(--primary)" stroke-width="1.5"><rect x="2" y="3" width="20" height="18" rx="2"/><line x1="2" y1="9" x2="22" y2="9"/><line x1="8" y1="3" x2="8" y2="9"/></svg>
          </div>
          <div>${statusBadge}</div>
        </div>
        <div style="display:grid; grid-template-columns: 1fr 1fr; gap:12px;">
          <div>
            <span style="font-size:12px; color:var(--gray-500);">Nombre</span>
            <p style="font-size:14px; font-weight:600;">${esc(c.nombre)}</p>
          </div>
          <div>
            <span style="font-size:12px; color:var(--gray-500);">NIF</span>
            <p style="font-size:14px; font-weight:500;">${esc(c.nif) || '—'}</p>
          </div>
          <div style="grid-column:1/-1;">
            <span style="font-size:12px; color:var(--gray-500);">Dirección</span>
            <p style="font-size:14px; font-weight:500;">${esc(c.direccion) || '—'}</p>
          </div>
          <div>
            <span style="font-size:12px; color:var(--gray-500);">Población</span>
            <p style="font-size:14px; font-weight:500;">${esc(c.poblacion) || '—'}</p>
          </div>
          <div>
            <span style="font-size:12px; color:var(--gray-500);">C.P.</span>
            <p style="font-size:14px; font-weight:500;">${esc(c.codigo_postal) || '—'}</p>
          </div>
          <div>
            <span style="font-size:12px; color:var(--gray-500);">Provincia</span>
            <p style="font-size:14px; font-weight:500;">${esc(c.provincia) || '—'}</p>
          </div>
          <div>
            <span style="font-size:12px; color:var(--gray-500);">Registrado</span>
            <p style="font-size:14px; font-weight:500;">${new Date(c.created_at).toLocaleDateString('es-ES')}</p>
          </div>
        </div>
      </div>
    `, `
      <button class="btn btn-secondary" onclick="closeModal()">Cerrar</button>
      <button class="btn btn-primary" onclick="Clientes.showForm('${c.id}')">Editar</button>
      <button class="btn ${c.activo ? 'btn-danger' : 'btn-success'} btn-sm" onclick="Clientes.toggleActive('${c.id}', ${!c.activo})">${c.activo ? 'Desactivar' : 'Activar'}</button>
      <button class="btn btn-sm" onclick="Clientes.deleteCliente('${c.id}')" style="background:#dc2626; color:#fff; border:none;">Eliminar</button>
    `);
  },

  // ====== FORMULARIO CREAR/EDITAR ======
  showForm(clienteId) {
    closeModal();
    const item = clienteId ? this.list.find(c => c.id === clienteId) : null;
    const isEdit = !!item;
    const title = isEdit ? 'Editar cliente' : 'Nuevo cliente';

    const formHTML = `
      <form id="cliente-form" style="display:flex; flex-direction:column; gap:4px;">
        <div class="form-group">
          <label for="cliente-nombre">Nombre / Razón social *</label>
          <input type="text" id="cliente-nombre" required value="${esc(item?.nombre)}" placeholder="Ej: Transportes García S.L.">
        </div>
        <div class="form-group">
          <label for="cliente-nif">NIF / CIF</label>
          <input type="text" id="cliente-nif" value="${esc(item?.nif)}" placeholder="Ej: B12345678" style="text-transform:uppercase;">
        </div>
        <div class="form-group">
          <label for="cliente-direccion">Dirección</label>
          <input type="text" id="cliente-direccion" value="${esc(item?.direccion)}" placeholder="Ej: C/ Mayor, 10">
        </div>
        <div class="form-row">
          <div class="form-group">
            <label for="cliente-poblacion">Población</label>
            <input type="text" id="cliente-poblacion" value="${esc(item?.poblacion)}" placeholder="Ej: Madrid">
          </div>
          <div class="form-group">
            <label for="cliente-cp">C. Postal</label>
            <input type="text" id="cliente-cp" value="${esc(item?.codigo_postal)}" placeholder="28001" maxlength="5">
          </div>
        </div>
        <div class="form-group">
          <label for="cliente-provincia">Provincia</label>
          <input type="text" id="cliente-provincia" value="${esc(item?.provincia)}" placeholder="Ej: Madrid">
        </div>
        <div id="cliente-form-error" class="error-msg" hidden></div>
      </form>
    `;

    showModal(title, formHTML, `
      <button class="btn btn-secondary" onclick="closeModal()">Cancelar</button>
      <button class="btn btn-primary" id="cliente-form-submit">
        <span class="btn-text">${isEdit ? 'Guardar cambios' : 'Crear cliente'}</span>
        <span class="btn-spinner" hidden></span>
      </button>
    `);

    document.getElementById('cliente-form-submit').addEventListener('click', () => {
      if (isEdit) {
        this.updateCliente(item.id);
      } else {
        this.createCliente();
      }
    });
  },

  // ====== CREAR ======
  async createCliente() {
    const form = document.getElementById('cliente-form');
    if (!form.reportValidity()) return;

    const btn = document.getElementById('cliente-form-submit');
    const errorEl = document.getElementById('cliente-form-error');
    errorEl.hidden = true;

    const record = {
      nombre: document.getElementById('cliente-nombre').value.trim(),
      nif: document.getElementById('cliente-nif').value.trim().toUpperCase() || null,
      direccion: document.getElementById('cliente-direccion').value.trim() || null,
      poblacion: document.getElementById('cliente-poblacion').value.trim() || null,
      codigo_postal: document.getElementById('cliente-cp').value.trim() || null,
      provincia: document.getElementById('cliente-provincia').value.trim() || null,
    };

    btn.disabled = true;
    btn.querySelector('.btn-text').textContent = 'Creando...';
    btn.querySelector('.btn-spinner').hidden = false;

    try {
      const { error } = await sbInsert('clientes', record);
      if (error) throw new Error(error.message);

      closeModal();
      showToast(`Cliente ${record.nombre} creado`);
      await this.loadClientes();
    } catch (err) {
      errorEl.textContent = err.message;
      errorEl.hidden = false;
    } finally {
      btn.disabled = false;
      btn.querySelector('.btn-text').textContent = 'Crear cliente';
      btn.querySelector('.btn-spinner').hidden = true;
    }
  },

  // ====== ACTUALIZAR ======
  async updateCliente(clienteId) {
    const form = document.getElementById('cliente-form');
    if (!form.reportValidity()) return;

    const btn = document.getElementById('cliente-form-submit');
    const errorEl = document.getElementById('cliente-form-error');
    errorEl.hidden = true;

    const updates = {
      nombre: document.getElementById('cliente-nombre').value.trim(),
      nif: document.getElementById('cliente-nif').value.trim().toUpperCase() || null,
      direccion: document.getElementById('cliente-direccion').value.trim() || null,
      poblacion: document.getElementById('cliente-poblacion').value.trim() || null,
      codigo_postal: document.getElementById('cliente-cp').value.trim() || null,
      provincia: document.getElementById('cliente-provincia').value.trim() || null,
    };

    btn.disabled = true;
    btn.querySelector('.btn-text').textContent = 'Guardando...';
    btn.querySelector('.btn-spinner').hidden = false;

    try {
      const { error } = await sbUpdate('clientes', 'id=eq.' + clienteId, updates);
      if (error) throw new Error(error.message);

      closeModal();
      showToast('Cambios guardados');
      await this.loadClientes();
    } catch (err) {
      errorEl.textContent = err.message;
      errorEl.hidden = false;
    } finally {
      btn.disabled = false;
      btn.querySelector('.btn-text').textContent = 'Guardar cambios';
      btn.querySelector('.btn-spinner').hidden = true;
    }
  },

  // ====== ACTIVAR/DESACTIVAR ======
  async toggleActive(clienteId, newState) {
    closeModal();
    const item = this.list.find(c => c.id === clienteId);
    const action = newState ? 'activar' : 'desactivar';

    confirmAction(
      `¿Seguro que quieres ${action} ${item.nombre}?`,
      async () => {
        const { error } = await sbUpdate('clientes', 'id=eq.' + clienteId, { activo: newState });

        if (error) {
          showToast(`Error al ${action}`, 'error');
          return;
        }

        showToast(`${item.nombre} ${newState ? 'activado' : 'desactivado'}`);
        await this.loadClientes();
      }
    );
  },

  // ====== ELIMINAR CLIENTE ======
  async deleteCliente(clienteId) {
    closeModal();
    const item = this.list.find(c => c.id === clienteId);
    if (!item) return;

    confirmAction(
      `¿Seguro que quieres ELIMINAR permanentemente "${item.nombre}"? Esta acción no se puede deshacer.`,
      async () => {
        try {
          const { error } = await sbDelete('clientes', 'id=eq.' + clienteId);
          if (error) throw new Error(error.message);

          showToast(`Cliente "${item.nombre}" eliminado`);
          await this.loadClientes();
        } catch (err) {
          showToast('Error eliminando: ' + err.message, 'error');
        }
      }
    );
  },

  // ====== HELPER: obtener clientes activos (para desplegables en DeCA) ======
  getClientesActivos() {
    return this.list.filter(c => c.activo);
  },

  // ============================================================
  // PESTAÑA MERCANCÍAS
  // ============================================================

  async _renderMercancias(container) {
    container.innerHTML = `
      <div class="section-header">
        <div class="search-inline">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input type="text" id="mercancias-search" placeholder="Buscar mercancía..." style="border:none; outline:none; font-size:14px; background:transparent; flex:1;" value="${esc(this.mercanciasSearch)}">
        </div>
        <button class="btn btn-primary btn-sm" id="btn-add-mercancia">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          Nueva
        </button>
      </div>
      <div id="mercancias-list" class="card-list">
        <div class="skeleton" style="height: 56px; margin-bottom: 8px;"></div>
        <div class="skeleton" style="height: 56px; margin-bottom: 8px;"></div>
        <div class="skeleton" style="height: 56px;"></div>
      </div>
    `;

    document.getElementById('mercancias-search').addEventListener('input', (e) => {
      this.mercanciasSearch = e.target.value.trim().toLowerCase();
      this._renderMercanciasList();
    });

    document.getElementById('btn-add-mercancia').addEventListener('click', () => this._showMercanciaForm());

    await this._loadMercancias();
  },

  async _loadMercancias() {
    const { data, error } = await sbSelect('mercancias', 'select=*&order=nombre.asc');
    if (error) {
      showToast('Error cargando mercancías', 'error');
      console.error(error);
      return;
    }
    this.mercanciasList = data || [];
    this._renderMercanciasList();
  },

  _renderMercanciasList() {
    const container = document.getElementById('mercancias-list');
    if (!container) return;

    const filtered = this.mercanciasSearch
      ? this.mercanciasList.filter(m => m.nombre.toLowerCase().includes(this.mercanciasSearch))
      : this.mercanciasList;

    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
            <polyline points="3.27 6.96 12 12.01 20.73 6.96"/>
            <line x1="12" y1="22.08" x2="12" y2="12"/>
          </svg>
          <p>${this.mercanciasSearch ? 'No se encontraron resultados' : 'No hay mercancías registradas'}</p>
        </div>
      `;
      return;
    }

    container.innerHTML = filtered.map(m => {
      const badge = m.activo !== false
        ? '<span class="badge badge-activo">Activa</span>'
        : '<span class="badge badge-inactivo">Inactiva</span>';
      return `
        <div class="user-card" data-id="${m.id}" style="cursor:pointer;">
          <div class="user-avatar" style="background:var(--warning-soft, #fef3c7); color:var(--warning, #d97706);">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5">
              <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
            </svg>
          </div>
          <div style="flex:1; min-width:0;">
            <div style="font-weight:600; color:var(--fg);">${esc(m.nombre)}</div>
          </div>
          ${badge}
        </div>
      `;
    }).join('');

    container.querySelectorAll('.user-card').forEach(card => {
      card.addEventListener('click', () => {
        const m = this.mercanciasList.find(x => x.id === card.dataset.id);
        if (m) this._showMercanciaDetail(m);
      });
    });
  },

  // ====== DETALLE MERCANCÍA ======
  _showMercanciaDetail(m) {
    const isActive = m.activo !== false;
    showModal(esc(m.nombre), `
      <div style="display:flex; flex-direction:column; gap:16px; align-items:center;">
        <div class="list-card-icon" style="width:64px;height:64px;background:var(--warning-soft, #fef3c7); color:var(--warning, #d97706);">
          <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
            <polyline points="3.27 6.96 12 12.01 20.73 6.96"/>
            <line x1="12" y1="22.08" x2="12" y2="12"/>
          </svg>
        </div>
        <div style="text-align:center;">
          <p style="font-size:18px; font-weight:700; margin:0 0 8px;">${esc(m.nombre)}</p>
          <span class="badge badge-${isActive ? 'activo' : 'inactivo'}">${isActive ? 'Activa' : 'Inactiva'}</span>
        </div>
      </div>
    `, `
      <button class="btn btn-secondary" onclick="closeModal()">Cerrar</button>
      <button class="btn btn-primary" onclick="Clientes._showMercanciaForm('${m.id}')">Editar</button>
      <button class="btn ${isActive ? 'btn-danger' : 'btn-success'} btn-sm" onclick="Clientes._toggleMercancia('${m.id}', ${!isActive})">${isActive ? 'Desactivar' : 'Activar'}</button>
      <button class="btn btn-sm" onclick="Clientes._deleteMercancia('${m.id}')" style="background:#dc2626; color:#fff; border:none;">Eliminar</button>
    `);
  },

  // ====== FORMULARIO CREAR/EDITAR MERCANCÍA ======
  _showMercanciaForm(mercanciaId) {
    closeModal();
    const item = mercanciaId ? this.mercanciasList.find(m => m.id === mercanciaId) : null;
    const isEdit = !!item;
    const title = isEdit ? 'Editar mercancía' : 'Nueva mercancía';

    showModal(title, `
      <form id="mercancia-form" style="display:flex; flex-direction:column; gap:8px;">
        <div class="form-group">
          <label for="mercancia-nombre">Nombre de la mercancía *</label>
          <input type="text" id="mercancia-nombre" required value="${esc(item?.nombre)}" placeholder="Ej: Cereales, Productos químicos...">
        </div>
        <div id="mercancia-form-error" class="error-msg" hidden></div>
      </form>
    `, `
      <button class="btn btn-secondary" onclick="closeModal()">Cancelar</button>
      <button class="btn btn-primary" id="mercancia-form-submit">
        <span class="btn-text">${isEdit ? 'Guardar cambios' : 'Crear mercancía'}</span>
        <span class="btn-spinner" hidden></span>
      </button>
    `);

    document.getElementById('mercancia-form-submit').addEventListener('click', async () => {
      const form = document.getElementById('mercancia-form');
      if (!form.reportValidity()) return;

      const btn = document.getElementById('mercancia-form-submit');
      const errorEl = document.getElementById('mercancia-form-error');
      errorEl.hidden = true;

      const nombre = document.getElementById('mercancia-nombre').value.trim();
      if (!nombre) return;

      btn.disabled = true;
      btn.querySelector('.btn-text').textContent = isEdit ? 'Guardando...' : 'Creando...';
      btn.querySelector('.btn-spinner').hidden = false;

      try {
        if (isEdit) {
          const { error } = await sbUpdate('mercancias', 'id=eq.' + item.id, { nombre });
          if (error) throw new Error(error.message);
          showToast('Mercancía actualizada');
        } else {
          const { error } = await sbInsert('mercancias', { nombre });
          if (error) throw new Error(error.message);
          showToast(`Mercancía "${nombre}" creada`);
        }
        closeModal();
        await this._loadMercancias();
      } catch (err) {
        errorEl.textContent = err.message;
        errorEl.hidden = false;
      } finally {
        btn.disabled = false;
        btn.querySelector('.btn-text').textContent = isEdit ? 'Guardar cambios' : 'Crear mercancía';
        btn.querySelector('.btn-spinner').hidden = true;
      }
    });
  },

  // ====== ACTIVAR/DESACTIVAR MERCANCÍA ======
  async _toggleMercancia(mercanciaId, newState) {
    closeModal();
    const item = this.mercanciasList.find(m => m.id === mercanciaId);
    const action = newState ? 'activar' : 'desactivar';

    confirmAction(
      `¿Seguro que quieres ${action} "${item.nombre}"?`,
      async () => {
        const { error } = await sbUpdate('mercancias', 'id=eq.' + mercanciaId, { activo: newState });
        if (error) {
          showToast(`Error al ${action}`, 'error');
          return;
        }
        showToast(`"${item.nombre}" ${newState ? 'activada' : 'desactivada'}`);
        await this._loadMercancias();
      }
    );
  },

  // ====== ELIMINAR MERCANCÍA ======
  async _deleteMercancia(mercanciaId) {
    closeModal();
    const item = this.mercanciasList.find(m => m.id === mercanciaId);
    if (!item) return;

    confirmAction(
      `¿Seguro que quieres ELIMINAR permanentemente "${item.nombre}"? Esta acción no se puede deshacer.`,
      async () => {
        try {
          const { error } = await sbDelete('mercancias', 'id=eq.' + mercanciaId);
          if (error) throw new Error(error.message);
          showToast(`Mercancía "${item.nombre}" eliminada`);
          await this._loadMercancias();
        } catch (err) {
          showToast('Error eliminando: ' + err.message, 'error');
        }
      }
    );
  }
};
