// ============================================================
// DeCA Manager — Gestión de DeCA (Chunk 3)
// ============================================================

const Decas = {
  list: [],
  vehiculosActivos: [],
  remolquesActivos: [],
  _page: 1,
  _perPage: 10,

  // Datos de empresa (fijos para Lotramos)
  EMPRESA: {
    nombre: 'Lotramos SL',
    nif: 'B45849353',
    direccion: 'AV. Principe, 82 - 45692 Malpica de Tajo',
  },

  // ====== RENDERIZAR VISTA PRINCIPAL ======
  async render(container) {
    const isAdmin = Auth.isAdmin();

    container.innerHTML = `
      <div class="section-header">
        <h3>${isAdmin ? 'Todas las DeCA' : 'Mis DeCA'}</h3>
        <div style="display:flex; gap:6px;">
          ${isAdmin ? `<button class="btn btn-sm" id="btn-exportar-decas" style="background:var(--bg-card); border:1px solid var(--border); color:var(--fg);">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            Excel
          </button>` : ''}
          <button class="btn btn-primary btn-sm" id="btn-crear-deca">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            Nueva DeCA
          </button>
        </div>
      </div>
      <div class="search-inline" style="margin-bottom:8px;">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        <input type="text" id="deca-search" placeholder="Buscar referencia, matrícula..." style="border:none; outline:none; font-size:14px; background:transparent; flex:1;">
      </div>
      <div style="display:flex; gap:8px; margin-bottom:8px; flex-wrap:wrap; align-items:center;">
        <div style="display:flex; align-items:center; gap:4px; flex:1; min-width:140px;">
          <label for="deca-fecha-desde" style="font-size:11px; color:var(--fg-muted); white-space:nowrap;">Desde</label>
          <input type="date" id="deca-fecha-desde" style="flex:1; font-size:12px; padding:6px 8px; border:1px solid var(--border); border-radius:8px; background:var(--bg-card); color:var(--fg); min-width:0;">
        </div>
        <div style="display:flex; align-items:center; gap:4px; flex:1; min-width:140px;">
          <label for="deca-fecha-hasta" style="font-size:11px; color:var(--fg-muted); white-space:nowrap;">Hasta</label>
          <input type="date" id="deca-fecha-hasta" style="flex:1; font-size:12px; padding:6px 8px; border:1px solid var(--border); border-radius:8px; background:var(--bg-card); color:var(--fg); min-width:0;">
        </div>
        <button type="button" id="deca-clear-dates" title="Limpiar fechas" style="background:none; border:none; cursor:pointer; padding:4px; color:var(--fg-muted); font-size:16px; line-height:1; display:none;">✕</button>
      </div>
      <div class="filter-chips" style="margin-bottom:12px; display:flex; gap:6px; flex-wrap:wrap;">
        <button class="chip active" data-estado="todos">Todos</button>
        <button class="chip" data-estado="activo">Activa</button>
        <button class="chip" data-estado="modificado">Modificada</button>
        <button class="chip" data-estado="anulado">Anulada</button>
        <button class="chip" data-estado="finalizado">Finalizada</button>
      </div>
      <div id="deca-list" class="card-list">
        <div class="skeleton" style="height: 80px; margin-bottom: 8px;"></div>
        <div class="skeleton" style="height: 80px; margin-bottom: 8px;"></div>
        <div class="skeleton" style="height: 80px;"></div>
      </div>
    `;

    document.getElementById('btn-crear-deca')?.addEventListener('click', () => this.showForm());
    document.getElementById('btn-exportar-decas')?.addEventListener('click', () => this.showExportModal());

    document.getElementById('deca-search').addEventListener('input', (e) => {
      this._searchQuery = e.target.value.trim().toLowerCase();
      this._page = 1;
      this.renderList();
    });

    // Filtros de fecha
    const fechaDesde = document.getElementById('deca-fecha-desde');
    const fechaHasta = document.getElementById('deca-fecha-hasta');
    const clearDates = document.getElementById('deca-clear-dates');

    const onDateChange = () => {
      this._fechaDesde = fechaDesde.value || '';
      this._fechaHasta = fechaHasta.value || '';
      clearDates.style.display = (this._fechaDesde || this._fechaHasta) ? 'block' : 'none';
      this._page = 1;
      this.renderList();
    };
    fechaDesde.addEventListener('change', onDateChange);
    fechaHasta.addEventListener('change', onDateChange);
    clearDates.addEventListener('click', () => {
      fechaDesde.value = '';
      fechaHasta.value = '';
      this._fechaDesde = '';
      this._fechaHasta = '';
      clearDates.style.display = 'none';
      this.renderList();
    });

    // Chips de estado
    document.querySelectorAll('.filter-chips .chip').forEach(chip => {
      chip.addEventListener('click', () => {
        document.querySelectorAll('.filter-chips .chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        this._estadoFilter = chip.dataset.estado;
        this._page = 1;
        this.renderList();
      });
    });

    this._searchQuery = '';
    this._fechaDesde = '';
    this._fechaHasta = '';
    this._estadoFilter = 'todos';
    await this.loadDecas();
  },

  // ====== CARGAR LISTA ======
  async loadDecas() {
    try {
      let params = 'select=*&order=created_at.desc';

      // Conductores solo ven las suyas (por conductor_id o creado_por)
      if (!Auth.isAdmin()) {
        params += '&or=(conductor_id.eq.' + Auth.currentProfile.id + ',creado_por.eq.' + Auth.currentProfile.id + ')';
      }

      const { data, error } = await sbSelect('decas', params);

      if (error) {
        showToast('Error cargando DeCA', 'error');
        console.error('loadDecas error:', error);
      }

      this.list = data || [];
    } catch (err) {
      console.error('loadDecas exception:', err);
      showToast('Error de conexión', 'error');
      this.list = [];
    }

    // SIEMPRE renderizar, incluso si la lista está vacía por error
    this.renderList();
  },

  // ====== RENDERIZAR LISTA ======
  renderList() {
    const container = document.getElementById('deca-list');
    if (!container) return;

    let items = this.list;

    // Filtro de texto
    if (this._searchQuery) {
      items = items.filter(d =>
        (d.referencia || '').toLowerCase().includes(this._searchQuery) ||
        (d.matricula_vehiculo || '').toLowerCase().includes(this._searchQuery) ||
        (d.origen || '').toLowerCase().includes(this._searchQuery) ||
        (d.destino || '').toLowerCase().includes(this._searchQuery) ||
        (d.nombre_conductor || '').toLowerCase().includes(this._searchQuery)
      );
    }

    // Filtro por fecha de transporte
    if (this._fechaDesde) {
      items = items.filter(d => d.fecha_transporte && d.fecha_transporte >= this._fechaDesde);
    }
    if (this._fechaHasta) {
      items = items.filter(d => d.fecha_transporte && d.fecha_transporte <= this._fechaHasta);
    }

    // Filtro por estado (chips)
    if (this._estadoFilter && this._estadoFilter !== 'todos') {
      items = items.filter(d => d.estado === this._estadoFilter);
    }

    if (items.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
            <polyline points="14,2 14,8 20,8"/>
          </svg>
          <p>${(this._searchQuery || this._fechaDesde || this._fechaHasta || (this._estadoFilter && this._estadoFilter !== 'todos')) ? 'No se encontraron resultados' : 'No hay DeCA creadas'}</p>
        </div>
      `;
      // Limpiar paginador si existe
      const pager = document.getElementById('deca-pager');
      if (pager) pager.innerHTML = '';
      return;
    }

    // Paginación
    const totalItems = items.length;
    const totalPages = Math.ceil(totalItems / this._perPage);
    if (this._page > totalPages) this._page = totalPages;
    if (this._page < 1) this._page = 1;
    const start = (this._page - 1) * this._perPage;
    const pageItems = items.slice(start, start + this._perPage);

    container.innerHTML = pageItems.map(d => {
      const estadoClass = {
        activo: 'badge-info',
        finalizado: 'badge-success',
        modificado: 'badge-warning',
        anulado: 'badge-danger',
      }[d.estado] || 'badge-info';

      const estadoLabel = {
        activo: 'Activa',
        finalizado: 'Finalizada',
        modificado: 'Modificada',
        anulado: 'Anulada',
      }[d.estado] || d.estado;

      const fecha = d.fecha_transporte
        ? new Date(d.fecha_transporte).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' })
        : '—';

      return `
        <div class="deca-item" data-id="${d.id}">
          <div style="flex:1; min-width:0;">
            <div class="deca-ref">${esc(d.referencia) || 'Sin ref.'} ${d.version > 1 ? '<span style="color:var(--fg-muted)">v' + d.version + '</span>' : ''}</div>
            <div class="deca-info">${esc(d.origen) || '?'} → ${esc(d.destino) || '?'}</div>
            <div class="deca-info">${fecha} · ${esc(d.matricula_vehiculo) || '—'} ${d.nombre_conductor ? '· ' + esc(d.nombre_conductor) : ''}</div>
          </div>
          <span class="badge ${estadoClass}" style="flex-shrink:0; font-size:11px;">${estadoLabel}</span>
        </div>
      `;
    }).join('');

    container.querySelectorAll('.deca-item').forEach(card => {
      card.addEventListener('click', () => {
        const d = this.list.find(x => x.id === card.dataset.id);
        if (d) this.showDetail(d);
      });
    });

    // Paginador
    this._renderPager(totalItems, totalPages);
  },

  _renderPager(totalItems, totalPages) {
    let pager = document.getElementById('deca-pager');
    if (!pager) {
      // Crear contenedor del paginador después de la lista
      const list = document.getElementById('deca-list');
      if (!list) return;
      pager = document.createElement('div');
      pager.id = 'deca-pager';
      list.parentNode.insertBefore(pager, list.nextSibling);
    }

    if (totalPages <= 1) {
      pager.innerHTML = `<div style="text-align:center; padding:8px; font-size:12px; color:var(--fg-muted);">${totalItems} DeCA${totalItems !== 1 ? 's' : ''}</div>`;
      return;
    }

    // Generar botones de página
    let pages = [];
    const current = this._page;

    // Siempre mostrar primera
    pages.push(1);

    // Rango alrededor de la página actual
    let rangeStart = Math.max(2, current - 1);
    let rangeEnd = Math.min(totalPages - 1, current + 1);

    if (rangeStart > 2) pages.push('...');
    for (let i = rangeStart; i <= rangeEnd; i++) pages.push(i);
    if (rangeEnd < totalPages - 1) pages.push('...');

    // Siempre mostrar última
    if (totalPages > 1) pages.push(totalPages);

    const btns = pages.map(p => {
      if (p === '...') return '<span style="padding:0 4px; color:var(--fg-muted);">…</span>';
      const isActive = p === current;
      return `<button class="pager-btn${isActive ? ' pager-active' : ''}" data-page="${p}">${p}</button>`;
    }).join('');

    pager.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:center; gap:4px; padding:12px 0; flex-wrap:wrap;">
        <button class="pager-btn" data-page="prev" ${current <= 1 ? 'disabled' : ''}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M15 18l-6-6 6-6"/></svg>
        </button>
        ${btns}
        <button class="pager-btn" data-page="next" ${current >= totalPages ? 'disabled' : ''}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M9 18l6-6-6-6"/></svg>
        </button>
      </div>
      <div style="text-align:center; font-size:11px; color:var(--fg-muted); padding-bottom:4px;">
        ${(this._page - 1) * this._perPage + 1}–${Math.min(this._page * this._perPage, totalItems)} de ${totalItems}
      </div>
    `;

    pager.querySelectorAll('.pager-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.page;
        if (val === 'prev') this._page = Math.max(1, this._page - 1);
        else if (val === 'next') this._page = Math.min(totalPages, this._page + 1);
        else this._page = parseInt(val);
        this.renderList();
        // Scroll arriba de la lista
        document.getElementById('deca-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  },

  // ====== DETALLE DE UNA DECA ======
  showDetail(d) {
    const fecha = d.fecha_transporte
      ? new Date(d.fecha_transporte).toLocaleDateString('es-ES')
      : '—';

    const estadoLabel = {
      activo: 'Activa', finalizado: 'Finalizada', modificado: 'Modificada', anulado: 'Anulada',
    }[d.estado] || d.estado;

    const estadoClass = {
      activo: 'badge-info', finalizado: 'badge-success', modificado: 'badge-warning', anulado: 'badge-danger',
    }[d.estado] || 'badge-info';

    showModal(esc(d.referencia) || 'DeCA', `
      <div style="display:flex; flex-direction:column; gap:14px; max-height:60vh; overflow-y:auto;">
        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
          <span class="badge ${estadoClass}">${estadoLabel}</span>
          ${d.version > 1 ? `<span class="badge badge-info">Version ${d.version}</span>` : ''}
        </div>
        ${d.estado === 'anulado' && d.motivo_anulacion ? `
        <div style="background:#fef2f2; border:1px solid #fecaca; border-radius:8px; padding:10px;">
          <span style="font-size:11px; color:var(--danger); font-weight:600;">Motivo de anulación</span>
          <p style="font-size:13px; margin-top:2px;">${esc(d.motivo_anulacion)}</p>
        </div>` : ''}

        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <div>
            <span style="font-size:11px; color:var(--gray-500);">Referencia</span>
            <p style="font-size:13px; font-weight:600;">${esc(d.referencia) || '—'}</p>
          </div>
          <div>
            <span style="font-size:11px; color:var(--gray-500);">N. expedicion</span>
            <p style="font-size:13px; font-weight:500;">${esc(d.num_expedicion) || '—'}</p>
          </div>
        </div>

        ${(d.nombre_cargador || d.nombre_destinatario) ? `
        <hr style="border:none; border-top:1px solid var(--gray-200); margin:2px 0;">
        <p style="font-size:11px; color:var(--primary); font-weight:600; text-transform:uppercase; margin-bottom:-6px;">Partes intervinientes</p>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <div>
            <span style="font-size:11px; color:var(--gray-500);">Cargador</span>
            <p style="font-size:13px; font-weight:500;">${esc(d.nombre_cargador) || '—'}</p>
            <p style="font-size:11px; color:var(--gray-500);">${esc(d.nif_cargador)}</p>
          </div>
          <div>
            <span style="font-size:11px; color:var(--gray-500);">Destinatario</span>
            <p style="font-size:13px; font-weight:500;">${esc(d.nombre_destinatario) || '—'}</p>
            <p style="font-size:11px; color:var(--gray-500);">${esc(d.nif_destinatario)}</p>
          </div>
        </div>
        ` : ''}

        <hr style="border:none; border-top:1px solid var(--gray-200); margin:2px 0;">
        <p style="font-size:11px; color:var(--primary); font-weight:600; text-transform:uppercase; margin-bottom:-6px;">Envio</p>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <div>
            <span style="font-size:11px; color:var(--gray-500);">Fecha transporte</span>
            <p style="font-size:13px; font-weight:500;">${fecha}</p>
          </div>
          <div>
            <span style="font-size:11px; color:var(--gray-500);">Hora carga</span>
            <p style="font-size:13px; font-weight:500;">${d.hora_carga || '—'}</p>
          </div>
          <div>
            <span style="font-size:11px; color:var(--gray-500);">Lugar de carga</span>
            <p style="font-size:13px; font-weight:500;">${esc(d.origen) || '—'}</p>
          </div>
          <div>
            <span style="font-size:11px; color:var(--gray-500);">Lugar de descarga</span>
            <p style="font-size:13px; font-weight:500;">${esc(d.destino) || '—'}</p>
          </div>
          <div style="grid-column:1/-1;">
            <span style="font-size:11px; color:var(--gray-500);">Mercancia</span>
            <p style="font-size:13px; font-weight:500;">${esc(d.descripcion_mercancia) || '—'}</p>
          </div>
          <div>
            <span style="font-size:11px; color:var(--gray-500);">Cantidad</span>
            <p style="font-size:13px; font-weight:500;">${d.cantidad ? Number(d.cantidad).toLocaleString('es-ES') + (d.unidad ? ' ' + esc(d.unidad) : '') : (d.peso ? Number(d.peso).toLocaleString('es-ES') + ' kg' : '—')}</p>
          </div>
        </div>

        <hr style="border:none; border-top:1px solid var(--gray-200); margin:2px 0;">
        <p style="font-size:11px; color:var(--primary); font-weight:600; text-transform:uppercase; margin-bottom:-6px;">Vehiculo y conductor</p>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <div>
            <span style="font-size:11px; color:var(--gray-500);">Conductor</span>
            <p style="font-size:13px; font-weight:500;">${esc(d.nombre_conductor) || '—'}</p>
          </div>
          <div>
            <span style="font-size:11px; color:var(--gray-500);">DNI conductor</span>
            <p style="font-size:13px; font-weight:500;">${esc(d.dni_conductor) || '—'}</p>
          </div>
          <div>
            <span style="font-size:11px; color:var(--gray-500);">Vehiculo</span>
            <p style="font-size:13px; font-weight:500;">${esc(d.matricula_vehiculo) || '—'}</p>
          </div>
          <div>
            <span style="font-size:11px; color:var(--gray-500);">Remolque</span>
            <p style="font-size:13px; font-weight:500;">${esc(d.matricula_remolque) || '—'}</p>
          </div>
          <div>
            <span style="font-size:11px; color:var(--gray-500);">Empresa</span>
            <p style="font-size:13px; font-weight:500;">${esc(d.empresa) || '—'}</p>
          </div>
          <div>
            <span style="font-size:11px; color:var(--gray-500);">NIF empresa</span>
            <p style="font-size:13px; font-weight:500;">${esc(d.nif_empresa) || '—'}</p>
          </div>
        </div>
      </div>
    `, `
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; width:100%;">
        <button class="btn btn-primary" style="background:#7c3aed; justify-content:center;" onclick="Decas.mostrarQR('${d.id}')">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="3" height="3"/><line x1="20" y1="14" x2="20" y2="20"/><line x1="14" y1="20" x2="20" y2="20"/></svg>
          QR
        </button>
        <button class="btn btn-primary" style="justify-content:center;" onclick="Decas.generarPDF('${d.id}')">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7,10 12,15 17,10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
          PDF
        </button>
        ${(d.estado === 'activo' || d.estado === 'modificado') ? `
        <button class="btn btn-primary" style="background:#f59e0b; justify-content:center;" onclick="Decas.showEditForm('${d.id}')">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          Editar
        </button>
        <button class="btn btn-primary" style="background:#059669; justify-content:center;" onclick="Decas.cambiarEstado('${d.id}', 'finalizado')">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M20 6L9 17l-5-5"/></svg>
          Finalizar
        </button>
        <button class="btn btn-secondary" style="color:var(--danger); border-color:var(--danger); justify-content:center;" onclick="Decas.cambiarEstado('${d.id}', 'anulado')">Anular</button>
        ` : `
        ${d.estado === 'finalizado' ? `
        <button class="btn btn-primary" style="background:#2563eb; justify-content:center;" onclick="Decas.repetirDeca('${d.id}')">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>
          Repetir DeCA
        </button>
        ` : ''}
        <button class="btn btn-secondary" style="${d.estado === 'finalizado' ? '' : 'grid-column:1/-1; '}justify-content:center;" onclick="closeModal()">Cerrar</button>
        `}
        <button class="btn btn-secondary" style="grid-column:1/-1; justify-content:center;" onclick="Decas.showTimeline('${d.id}')">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12,6 12,12 16,14"/></svg>
          Historial
        </button>
      </div>
    `);
  },

  // ====== REPETIR DECA (solo finalizadas) ======
  repetirDeca(id) {
    const d = this.list.find(x => x.id === id);
    if (!d) return;
    closeModal();
    this.showForm({
      cargador_id: d.cargador_id,
      destinatario_id: d.destinatario_id,
      origen: d.origen,
      destino: d.destino,
      descripcion_mercancia: d.descripcion_mercancia,
      cantidad: d.cantidad,
      unidad: d.unidad,
      vehiculo_id: d.vehiculo_id,
      remolque_id: d.remolque_id,
      conductor_id: d.conductor_id,
    });
  },

  // ====== FORMULARIO CREAR DECA ======
  async showForm(prefill) {
    closeModal();

    // Cargar vehículos, remolques, conductores y clientes en paralelo
    const [vehiculos, remolques, conductores, clientesRes, mercanciasRes] = await Promise.all([
      sbSelect('vehiculos', 'select=id,matricula,marca,modelo,num_autorizacion&activo=eq.true&order=matricula.asc'),
      sbSelect('remolques', 'select=id,matricula,marca,modelo&activo=eq.true&order=matricula.asc'),
      sbSelect('profiles', 'select=id,user_id,nombre,apellidos,dni&activo=eq.true&rol=eq.conductor&order=nombre.asc'),
      sbSelect('clientes', 'select=id,nombre,nif,direccion,poblacion,codigo_postal,provincia&activo=eq.true&order=nombre.asc'),
      sbSelect('mercancias', 'select=id,nombre&activo=eq.true&order=nombre.asc'),
    ]);

    this.vehiculosActivos = vehiculos.data || [];
    this.remolquesActivos = remolques.data || [];
    const conductoresActivos = conductores.data || [];
    this._clientesActivos = clientesRes.data || [];

    // Incluir admins también como posibles conductores
    const admins = await sbSelect('profiles', 'select=id,user_id,nombre,apellidos,dni&activo=eq.true&rol=eq.admin&order=nombre.asc');
    const todosConductores = [...conductoresActivos, ...(admins.data || [])];

    const hoy = new Date().toISOString().split('T')[0];

    // Construir opciones de mercancías predefinidas
    const mercanciaOptions = (mercanciasRes.data || []).map(m =>
      `<option value="${esc(m.nombre)}">${esc(m.nombre)}</option>`
    ).join('');

    // Construir opciones de clientes con data-* para copiar datos al registro
    const clienteOptions = this._clientesActivos.map(c => {
      const dir = [c.direccion, c.poblacion, c.codigo_postal, c.provincia].filter(Boolean).join(', ');
      return `<option value="${c.id}" data-nombre="${esc(c.nombre)}" data-nif="${esc(c.nif)}" data-direccion="${esc(dir)}">${esc(c.nombre)}${c.nif ? ' (' + esc(c.nif) + ')' : ''}</option>`;
    }).join('');

    const formHTML = `
      <form id="deca-form" style="display:flex; flex-direction:column; gap:4px; max-height:65vh; overflow-y:auto; padding-right:4px;">

        <p style="font-size:12px; color:var(--gray-500); margin-bottom:4px; font-weight:600; text-transform:uppercase; letter-spacing:0.5px;">Partes intervinientes</p>

        <div class="form-group">
          <label for="deca-cargador">Cargador / Expedidor *</label>
          <div style="display:flex; gap:6px;">
            <select id="deca-cargador" required style="flex:1;">
              <option value="">Seleccionar cargador</option>
              ${clienteOptions}
            </select>
            <button type="button" class="btn btn-sm" onclick="document.getElementById('nuevo-cliente-cargador-box').hidden=false" style="background:var(--primary); color:#fff; border:none; white-space:nowrap; padding:6px 10px; font-size:12px; border-radius:6px; cursor:pointer;">+ Nuevo</button>
          </div>
          <div id="nuevo-cliente-cargador-box" hidden style="margin-top:6px; border:1px dashed var(--primary); border-radius:8px; padding:10px; background:var(--bg-card);">
            <p style="font-size:11px; font-weight:600; color:var(--primary); margin-bottom:6px;">Nuevo cliente (cargador)</p>
            <div style="display:flex; flex-direction:column; gap:6px;">
              <input type="text" id="nuevo-cliente-cargador-nombre" placeholder="Nombre o razón social *" style="font-size:13px;">
              <input type="text" id="nuevo-cliente-cargador-nif" placeholder="NIF / CIF *" style="font-size:13px;">
              <input type="text" id="nuevo-cliente-cargador-direccion" placeholder="Dirección" style="font-size:13px;">
              <div style="display:flex; gap:6px;">
                <input type="text" id="nuevo-cliente-cargador-poblacion" placeholder="Población" style="font-size:13px; flex:1;">
                <input type="text" id="nuevo-cliente-cargador-cp" placeholder="C.P." style="font-size:13px; width:80px;">
              </div>
              <input type="text" id="nuevo-cliente-cargador-provincia" placeholder="Provincia" style="font-size:13px;">
              <div style="display:flex; gap:6px; justify-content:flex-end;">
                <button type="button" class="btn btn-sm" onclick="document.getElementById('nuevo-cliente-cargador-box').hidden=true" style="padding:4px 10px; font-size:12px;">Cancelar</button>
                <button type="button" class="btn btn-sm btn-primary" onclick="Decas._guardarClienteRapido('cargador')" style="padding:4px 10px; font-size:12px;">Guardar</button>
              </div>
            </div>
          </div>
        </div>

        <div class="form-group">
          <label for="deca-destinatario">Destinatario *</label>
          <div style="display:flex; gap:6px;">
            <select id="deca-destinatario" required style="flex:1;">
              <option value="">Seleccionar destinatario</option>
              ${clienteOptions}
            </select>
            <button type="button" class="btn btn-sm" onclick="document.getElementById('nuevo-cliente-destinatario-box').hidden=false" style="background:var(--primary); color:#fff; border:none; white-space:nowrap; padding:6px 10px; font-size:12px; border-radius:6px; cursor:pointer;">+ Nuevo</button>
          </div>
          <div id="nuevo-cliente-destinatario-box" hidden style="margin-top:6px; border:1px dashed var(--primary); border-radius:8px; padding:10px; background:var(--bg-card);">
            <p style="font-size:11px; font-weight:600; color:var(--primary); margin-bottom:6px;">Nuevo cliente (destinatario)</p>
            <div style="display:flex; flex-direction:column; gap:6px;">
              <input type="text" id="nuevo-cliente-destinatario-nombre" placeholder="Nombre o razón social *" style="font-size:13px;">
              <input type="text" id="nuevo-cliente-destinatario-nif" placeholder="NIF / CIF *" style="font-size:13px;">
              <input type="text" id="nuevo-cliente-destinatario-direccion" placeholder="Dirección" style="font-size:13px;">
              <div style="display:flex; gap:6px;">
                <input type="text" id="nuevo-cliente-destinatario-poblacion" placeholder="Población" style="font-size:13px; flex:1;">
                <input type="text" id="nuevo-cliente-destinatario-cp" placeholder="C.P." style="font-size:13px; width:80px;">
              </div>
              <input type="text" id="nuevo-cliente-destinatario-provincia" placeholder="Provincia" style="font-size:13px;">
              <div style="display:flex; gap:6px; justify-content:flex-end;">
                <button type="button" class="btn btn-sm" onclick="document.getElementById('nuevo-cliente-destinatario-box').hidden=true" style="padding:4px 10px; font-size:12px;">Cancelar</button>
                <button type="button" class="btn btn-sm btn-primary" onclick="Decas._guardarClienteRapido('destinatario')" style="padding:4px 10px; font-size:12px;">Guardar</button>
              </div>
            </div>
          </div>
        </div>

        <hr style="border:none; border-top:1px solid var(--gray-200); margin:8px 0;">
        <p style="font-size:12px; color:var(--gray-500); margin-bottom:4px; font-weight:600; text-transform:uppercase; letter-spacing:0.5px;">Datos del envio</p>

        <div class="form-row">
          <div class="form-group">
            <label for="deca-fecha">Fecha de transporte *</label>
            <input type="date" id="deca-fecha" required value="${hoy}">
          </div>
          <div class="form-group">
            <label for="deca-hora-carga">Hora de carga</label>
            <input type="time" id="deca-hora-carga">
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="deca-origen">Lugar de carga *</label>
            <input type="text" id="deca-origen" required placeholder="Ciudad o dirección">
          </div>
          <div class="form-group">
            <label for="deca-destino">Lugar de descarga *</label>
            <input type="text" id="deca-destino" required placeholder="Ciudad o dirección">
          </div>
        </div>

        <div class="form-group">
          <label for="deca-mercancia">Naturaleza de la mercancia *</label>
          <select id="deca-mercancia" required>
            <option value="">Seleccionar mercancia</option>
            ${mercanciaOptions}
            <option value="__nueva__">+ Añadir nueva...</option>
          </select>
          <div id="nueva-mercancia-box" hidden style="margin-top:6px; display:flex; gap:6px; align-items:center;">
            <input type="text" id="nueva-mercancia-input" placeholder="Nombre de la mercancia" style="flex:1;">
            <button type="button" class="btn btn-primary btn-sm" id="btn-guardar-mercancia" style="white-space:nowrap; padding:6px 12px;">Guardar</button>
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="deca-cantidad">Cantidad *</label>
            <input type="number" id="deca-cantidad" min="0" step="0.01" required placeholder="0">
          </div>
          <div class="form-group">
            <label for="deca-unidad">Unidad *</label>
            <select id="deca-unidad" required>
              <option value="">Seleccionar</option>
              <option value="kg">Kilogramos (kg)</option>
              <option value="toneladas">Toneladas</option>
              <option value="litros">Litros</option>
              <option value="m³">Metros cúbicos (m³)</option>
              <option value="palets">Palets</option>
              <option value="unidades">Unidades</option>
              <option value="bultos">Bultos</option>
            </select>
          </div>
        </div>

        <hr style="border:none; border-top:1px solid var(--gray-200); margin:8px 0;">
        <p style="font-size:12px; color:var(--gray-500); margin-bottom:4px; font-weight:600; text-transform:uppercase; letter-spacing:0.5px;">Conductor y vehiculo</p>

        <div class="form-group">
          <label for="deca-conductor">Conductor *</label>
          <select id="deca-conductor" required>
            <option value="">Seleccionar conductor</option>
            ${todosConductores.map(c => `<option value="${c.id}" data-nombre="${esc(c.nombre)} ${esc(c.apellidos)}" data-dni="${esc(c.dni)}">${esc(c.nombre)} ${esc(c.apellidos)}</option>`).join('')}
          </select>
        </div>

        <div class="form-group">
          <label for="deca-vehiculo">Vehiculo *</label>
          <select id="deca-vehiculo" required>
            <option value="">Seleccionar vehiculo</option>
            ${this.vehiculosActivos.map(v => `<option value="${v.id}" data-matricula="${esc(v.matricula)}" data-num-autorizacion="${esc(v.num_autorizacion)}">${esc(v.matricula)}${v.marca ? ' -- ' + esc(v.marca) : ''}${v.modelo ? ' ' + esc(v.modelo) : ''}</option>`).join('')}
          </select>
        </div>

        <div class="form-group">
          <label for="deca-remolque">Remolque</label>
          <select id="deca-remolque">
            <option value="">Sin remolque</option>
            ${this.remolquesActivos.map(r => `<option value="${r.id}" data-matricula="${esc(r.matricula)}">${esc(r.matricula)}${r.marca ? ' -- ' + esc(r.marca) : ''}${r.modelo ? ' ' + esc(r.modelo) : ''}</option>`).join('')}
          </select>
        </div>

        <div id="deca-form-error" class="error-msg" hidden></div>
      </form>
    `;

    showModal('Nueva DeCA', formHTML, `
      <button class="btn btn-secondary" onclick="closeModal()">Cancelar</button>
      <button class="btn btn-primary" id="deca-form-submit">
        <span class="btn-text">Crear DeCA</span>
        <span class="btn-spinner" hidden></span>
      </button>
    `);

    document.getElementById('deca-form-submit').addEventListener('click', () => this.previsualizarDeca());
    this._setupMercanciaSelector();
    this._setupAutocompleteMunicipios();

    // Pre-rellenar si viene de "Repetir DeCA"
    if (prefill) {
      if (prefill.cargador_id) document.getElementById('deca-cargador').value = prefill.cargador_id;
      if (prefill.destinatario_id) document.getElementById('deca-destinatario').value = prefill.destinatario_id;
      if (prefill.origen) document.getElementById('deca-origen').value = prefill.origen;
      if (prefill.destino) document.getElementById('deca-destino').value = prefill.destino;
      if (prefill.descripcion_mercancia) {
        const selMerc = document.getElementById('deca-mercancia');
        // Si la mercancía no existe como opción, añadirla
        if (!Array.from(selMerc.options).some(o => o.value === prefill.descripcion_mercancia)) {
          const opt = document.createElement('option');
          opt.value = prefill.descripcion_mercancia;
          opt.textContent = prefill.descripcion_mercancia;
          selMerc.insertBefore(opt, selMerc.querySelector('option[value="__nueva__"]'));
        }
        selMerc.value = prefill.descripcion_mercancia;
      }
      if (prefill.cantidad) document.getElementById('deca-cantidad').value = prefill.cantidad;
      if (prefill.unidad) document.getElementById('deca-unidad').value = prefill.unidad;
      if (prefill.conductor_id) document.getElementById('deca-conductor').value = prefill.conductor_id;
      if (prefill.vehiculo_id) document.getElementById('deca-vehiculo').value = prefill.vehiculo_id;
      if (prefill.remolque_id) document.getElementById('deca-remolque').value = prefill.remolque_id;
    }
  },

  // ====== PREVISUALIZAR ANTES DE CREAR ======
  previsualizarDeca() {
    const form = document.getElementById('deca-form');
    if (!form.reportValidity()) return;

    // Recoger datos del formulario
    const cargadorSelect = document.getElementById('deca-cargador');
    const destinatarioSelect = document.getElementById('deca-destinatario');
    const conductorSelect = document.getElementById('deca-conductor');
    const vehiculoSelect = document.getElementById('deca-vehiculo');
    const remolqueSelect = document.getElementById('deca-remolque');

    const cargadorOption = cargadorSelect.selectedOptions[0];
    const destinatarioOption = destinatarioSelect.selectedOptions[0];
    const conductorOption = conductorSelect.selectedOptions[0];
    const vehiculoOption = vehiculoSelect.selectedOptions[0];
    const remolqueOption = remolqueSelect.selectedOptions[0];

    const fecha = document.getElementById('deca-fecha').value;
    const horaCarga = document.getElementById('deca-hora-carga').value || null;
    const fechaFormateada = fecha
      ? new Date(fecha + 'T00:00:00').toLocaleDateString('es-ES', { day: '2-digit', month: 'long', year: 'numeric' })
      : '—';

    // Guardar datos temporalmente para la confirmación
    this._pendingRecord = {
      fecha_transporte: fecha,
      hora_carga: horaCarga,
      origen: document.getElementById('deca-origen').value.trim(),
      destino: document.getElementById('deca-destino').value.trim(),
      descripcion_mercancia: this._getMercanciaValue(),
      cantidad: document.getElementById('deca-cantidad').value ? parseFloat(document.getElementById('deca-cantidad').value) : null,
      unidad: document.getElementById('deca-unidad').value || null,
      // Cargador
      cargador_id: cargadorSelect.value,
      nombre_cargador: cargadorOption?.dataset.nombre || '',
      nif_cargador: cargadorOption?.dataset.nif || '',
      direccion_cargador: cargadorOption?.dataset.direccion || '',
      // Destinatario
      destinatario_id: destinatarioSelect.value,
      nombre_destinatario: destinatarioOption?.dataset.nombre || '',
      nif_destinatario: destinatarioOption?.dataset.nif || '',
      direccion_destinatario: destinatarioOption?.dataset.direccion || '',
      // Vehiculo y conductor
      vehiculo_id: vehiculoSelect.value,
      matricula_vehiculo: vehiculoOption?.dataset.matricula || '',
      num_autorizacion: vehiculoOption?.dataset.numAutorizacion || '',
      remolque_id: remolqueSelect.value || null,
      matricula_remolque: remolqueOption?.dataset.matricula || null,
      conductor_id: conductorSelect.value,
      nombre_conductor: conductorOption?.dataset.nombre || '',
      dni_conductor: conductorOption?.dataset.dni || '',
    };

    const r = this._pendingRecord;

    // Mostrar resumen para confirmar
    showModal('Confirmar DeCA', `
      <div style="display:flex; flex-direction:column; gap:12px;">
        <p style="font-size:13px; color:var(--gray-500); margin-bottom:4px;">Revisa los datos antes de crear la DeCA:</p>

        <div style="background:var(--gray-50); border-radius:10px; padding:14px; display:grid; grid-template-columns:1fr 1fr; gap:8px;">
          <p style="font-size:11px; color:var(--primary); font-weight:600; text-transform:uppercase; grid-column:1/-1; margin-bottom:2px;">Partes intervinientes</p>
          <div>
            <span style="font-size:11px; color:var(--gray-500);">Cargador</span>
            <p style="font-size:13px; font-weight:600;">${esc(r.nombre_cargador)}</p>
            <p style="font-size:11px; color:var(--gray-500);">${esc(r.nif_cargador)}</p>
          </div>
          <div>
            <span style="font-size:11px; color:var(--gray-500);">Destinatario</span>
            <p style="font-size:13px; font-weight:600;">${esc(r.nombre_destinatario)}</p>
            <p style="font-size:11px; color:var(--gray-500);">${esc(r.nif_destinatario)}</p>
          </div>
        </div>

        <div style="background:var(--gray-50); border-radius:10px; padding:14px; display:grid; grid-template-columns:1fr 1fr; gap:8px;">
          <p style="font-size:11px; color:var(--primary); font-weight:600; text-transform:uppercase; grid-column:1/-1; margin-bottom:2px;">Envio</p>
          <div>
            <span style="font-size:11px; color:var(--gray-500);">Fecha</span>
            <p style="font-size:13px; font-weight:600;">${fechaFormateada}</p>
          </div>
          <div>
            <span style="font-size:11px; color:var(--gray-500);">Hora carga</span>
            <p style="font-size:13px; font-weight:500;">${esc(r.hora_carga) || '—'}</p>
          </div>
          <div>
            <span style="font-size:11px; color:var(--gray-500);">Lugar de carga</span>
            <p style="font-size:13px; font-weight:600;">${esc(r.origen)}</p>
          </div>
          <div>
            <span style="font-size:11px; color:var(--gray-500);">Lugar de descarga</span>
            <p style="font-size:13px; font-weight:600;">${esc(r.destino)}</p>
          </div>
          <div style="grid-column:1/-1;">
            <span style="font-size:11px; color:var(--gray-500);">Mercancia</span>
            <p style="font-size:13px; font-weight:500;">${esc(r.descripcion_mercancia)}</p>
          </div>
          <div>
            <span style="font-size:11px; color:var(--gray-500);">Cantidad</span>
            <p style="font-size:13px; font-weight:500;">${r.cantidad ? Number(r.cantidad).toLocaleString('es-ES') + ' ' + esc(r.unidad) : '—'}</p>
          </div>
        </div>

        <div style="background:var(--gray-50); border-radius:10px; padding:14px; display:grid; grid-template-columns:1fr 1fr; gap:8px;">
          <p style="font-size:11px; color:var(--primary); font-weight:600; text-transform:uppercase; grid-column:1/-1; margin-bottom:2px;">Vehiculo y conductor</p>
          <div>
            <span style="font-size:11px; color:var(--gray-500);">Conductor</span>
            <p style="font-size:13px; font-weight:500;">${esc(r.nombre_conductor)}</p>
          </div>
          <div>
            <span style="font-size:11px; color:var(--gray-500);">DNI</span>
            <p style="font-size:13px; font-weight:500;">${esc(r.dni_conductor) || '—'}</p>
          </div>
          <div>
            <span style="font-size:11px; color:var(--gray-500);">Vehiculo</span>
            <p style="font-size:13px; font-weight:500;">${esc(r.matricula_vehiculo)}</p>
          </div>
          <div>
            <span style="font-size:11px; color:var(--gray-500);">Remolque</span>
            <p style="font-size:13px; font-weight:500;">${esc(r.matricula_remolque) || 'Sin remolque'}</p>
          </div>
        </div>

        <div id="deca-confirm-error" class="error-msg" hidden></div>
      </div>
    `, `
      <button class="btn btn-secondary" onclick="Decas.showForm()">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 18l-6-6 6-6"/></svg>
        Volver
      </button>
      <button class="btn btn-primary" id="deca-confirm-btn">
        <span class="btn-text">Confirmar y crear</span>
        <span class="btn-spinner" hidden></span>
      </button>
    `);

    document.getElementById('deca-confirm-btn').addEventListener('click', () => this.crearDeca());
  },

  // ====== CREAR DECA (después de confirmar) ======
  async crearDeca() {
    const btn = document.getElementById('deca-confirm-btn');
    const errorEl = document.getElementById('deca-confirm-error');
    if (!errorEl || !btn) return;
    errorEl.hidden = true;

    btn.disabled = true;
    btn.querySelector('.btn-text').textContent = 'Creando...';
    btn.querySelector('.btn-spinner').hidden = false;

    try {
      const r = this._pendingRecord;
      if (!r) throw new Error('No hay datos pendientes');
      const referencia = this.generarReferencia();
      const qrUrl = `https://deca-manager.netlify.app/deca.html?ref=${referencia}`;

      // Auto-generar num_expedicion = referencia
      const numExpedicion = referencia;

      const record = {
        referencia,
        version: 1,
        estado: 'activo',
        fecha_transporte: r.fecha_transporte,
        hora_carga: r.hora_carga,
        num_expedicion: numExpedicion,
        origen: r.origen,
        destino: r.destino,
        descripcion_mercancia: r.descripcion_mercancia,
        cantidad: r.cantidad,
        unidad: r.unidad,
        // Cargador
        cargador_id: r.cargador_id,
        nombre_cargador: r.nombre_cargador,
        nif_cargador: r.nif_cargador,
        direccion_cargador: r.direccion_cargador,
        // Destinatario
        destinatario_id: r.destinatario_id,
        nombre_destinatario: r.nombre_destinatario,
        nif_destinatario: r.nif_destinatario,
        direccion_destinatario: r.direccion_destinatario,
        // Vehiculo y conductor
        vehiculo_id: r.vehiculo_id,
        matricula_vehiculo: r.matricula_vehiculo,
        remolque_id: r.remolque_id,
        matricula_remolque: r.matricula_remolque,
        conductor_id: r.conductor_id,
        nombre_conductor: r.nombre_conductor,
        dni_conductor: r.dni_conductor,
        empresa: this.EMPRESA.nombre,
        nif_empresa: this.EMPRESA.nif || null,
        num_autorizacion: r.num_autorizacion || null,
        qr_code: qrUrl,
        creado_por: Auth.currentProfile.id,
      };

      const { data: inserted, error } = await sbInsert('decas', record);
      if (error) throw new Error(error.message);
      const data = Array.isArray(inserted) ? inserted[0] : inserted;

      if (!data) {
        console.warn('[DeCA] INSERT OK pero no devolvió datos');
      }

      // Registrar en historial
      if (data) {
        sbInsert('deca_historial', {
          deca_id: data.id,
          version: 1,
          campo: 'creacion',
          valor_anterior: null,
          valor_nuevo: 'activo',
          modificado_por: Auth.currentProfile.id,
        }).catch(e => console.error('[Historial] Error creacion:', e));
      }

      closeModal();
      showToast(`DeCA ${referencia} creada`);
      this._pendingRecord = null;

      await this.loadDecas();

      // Enviar por email en segundo plano (no bloquea)
      if (data) this._enviarPorEmail(data);

      // Auto-mostrar detalle de la DeCA recién creada
      const nuevaDeca = this.list.find(d => d.referencia === referencia);
      if (nuevaDeca) {
        this.showDetail(nuevaDeca);
      }

    } catch (err) {
      console.error('[DeCA] Error creando:', err);
      const modal = document.getElementById('modal-overlay');
      if (errorEl && modal && !modal.hidden) {
        errorEl.textContent = err.message;
        errorEl.hidden = false;
      } else {
        showToast(err.message || 'Error al crear DeCA', 'error');
      }
    } finally {
      if (btn && btn.isConnected) {
        btn.disabled = false;
        const txt = btn.querySelector('.btn-text');
        const sp = btn.querySelector('.btn-spinner');
        if (txt) txt.textContent = 'Confirmar y crear';
        if (sp) sp.hidden = true;
      }
    }
  },

  // ====== GENERAR REFERENCIA ÚNICA ======
  generarReferencia() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    // Token alfanumérico de 8 chars (62^8 = 218 billones de combinaciones)
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    const arr = crypto.getRandomValues(new Uint8Array(8));
    const token = Array.from(arr, b => chars[b % chars.length]).join('');
    return `DECA-${y}${m}${d}-${token}`;
  },

  // ====== GENERAR PDF CON QR ======
  async generarPDF(decaId) {
    const deca = this.list.find(d => d.id === decaId);
    if (!deca) {
      // Cargar si no está en la lista
      const { data } = await sbSelect('decas', 'select=*&id=eq.' + decaId);
      const fila = Array.isArray(data) ? data[0] : data;
      if (!fila) { showToast('DeCA no encontrada', 'error'); return; }
      this._generarPDFConDatos(fila);
      return;
    }
    this._generarPDFConDatos(deca);
  },

  // ====== MOSTRAR QR EN PANTALLA (para Guardia Civil) ======
  async mostrarQR(decaId) {
    let d = this.list.find(x => x.id === decaId);
    if (!d) {
      // Fallback: cargar de la BD
      const { data } = await sbSelect('decas', 'select=*&id=eq.' + decaId);
      d = Array.isArray(data) ? data[0] : data;
      if (!d) { showToast('DeCA no encontrada', 'error'); return; }
    }

    const qrUrl = d.qr_code || `https://deca-manager.netlify.app/deca.html?ref=${d.referencia}`;

    // Crear overlay a pantalla completa
    const overlay = document.createElement('div');
    overlay.id = 'qr-fullscreen';
    overlay.style.cssText = `
      position:fixed; top:0; left:0; right:0; bottom:0;
      background:white; z-index:10000;
      display:flex; flex-direction:column; align-items:center; justify-content:center;
      padding:24px;
    `;

    overlay.innerHTML = `
      <div style="text-align:center; width:100%; max-width:400px;">
        <div style="margin-bottom:16px;">
          <svg width="40" height="40" viewBox="0 0 56 56" fill="none">
            <rect width="56" height="56" rx="14" fill="#1a56db"/>
            <path d="M16 18h24v4H16zM16 26h24v4H16zM16 34h16v4H16zM38 30l6 8h-12z" fill="white"/>
          </svg>
        </div>
        <h2 style="font-size:18px; font-weight:700; color:#111827; margin-bottom:4px;">DeCA — ${d.referencia}</h2>
        <p style="font-size:13px; color:#6b7280; margin-bottom:20px;">${d.origen || '?'} → ${d.destino || '?'} · ${d.fecha_transporte ? new Date(d.fecha_transporte).toLocaleDateString('es-ES') : '—'}</p>
        <canvas id="qr-canvas-full" style="width:260px; height:260px; border:3px solid #e5e7eb; border-radius:12px; padding:12px; background:white;"></canvas>
        <p style="font-size:12px; color:#9ca3af; margin-top:12px;">Escanear para descargar el documento DeCA</p>
        <p style="font-size:11px; color:#d1d5db; margin-top:4px;">Conforme a Orden FOM/2861/2012 mod. por Orden TRM/282/2026</p>
        <button id="qr-close-btn" style="
          margin-top:24px; padding:14px 40px;
          background:#1a56db; color:white; border:none; border-radius:10px;
          font-size:15px; font-weight:600; cursor:pointer; font-family:inherit;
        ">Cerrar</button>
      </div>
    `;

    document.body.appendChild(overlay);

    // Generar QR con QRious directamente en el canvas
    if (typeof QRious !== 'undefined') {
      const canvas = document.getElementById('qr-canvas-full');
      new QRious({
        element: canvas,
        value: qrUrl,
        size: 520,
        level: 'M',
        backgroundAlpha: 1,
        foreground: '#000000',
        background: '#ffffff',
      });
    }

    // Cerrar
    document.getElementById('qr-close-btn').addEventListener('click', () => {
      overlay.remove();
    });
  },

  // ====== FORMULARIO EDITAR DECA ======
  async showEditForm(decaId) {
    closeModal();

    // Buscar la DeCA en la lista cargada
    let deca = this.list.find(d => d.id === decaId);
    if (!deca) {
      const { data } = await sbSelect('decas', 'select=*&id=eq.' + decaId);
      deca = Array.isArray(data) ? data[0] : data;
    }
    if (!deca) { showToast('DeCA no encontrada', 'error'); return; }
    if (deca.estado !== 'activo' && deca.estado !== 'modificado') {
      showToast('Solo se pueden editar DeCA activas o modificadas', 'error');
      return;
    }

    // Guardar datos originales para comparar después
    this._editOriginal = { ...deca };

    // Cargar listas en paralelo
    const [vehiculos, remolques, conductores, clientesRes, mercanciasRes] = await Promise.all([
      sbSelect('vehiculos', 'select=id,matricula,marca,modelo,num_autorizacion&activo=eq.true&order=matricula.asc'),
      sbSelect('remolques', 'select=id,matricula,marca,modelo&activo=eq.true&order=matricula.asc'),
      sbSelect('profiles', 'select=id,user_id,nombre,apellidos,dni&activo=eq.true&rol=eq.conductor&order=nombre.asc'),
      sbSelect('clientes', 'select=id,nombre,nif,direccion,poblacion,codigo_postal,provincia&activo=eq.true&order=nombre.asc'),
      sbSelect('mercancias', 'select=id,nombre&activo=eq.true&order=nombre.asc'),
    ]);

    this.vehiculosActivos = vehiculos.data || [];
    this.remolquesActivos = remolques.data || [];
    const conductoresActivos = conductores.data || [];
    this._clientesActivos = clientesRes.data || [];

    const admins = await sbSelect('profiles', 'select=id,user_id,nombre,apellidos,dni&activo=eq.true&rol=eq.admin&order=nombre.asc');
    const todosConductores = [...conductoresActivos, ...(admins.data || [])];

    // Construir opciones de mercancías (incluir valor actual si no está en la lista)
    const mercList = (mercanciasRes.data || []);
    const mercExiste = deca.descripcion_mercancia && !mercList.find(m => m.nombre === deca.descripcion_mercancia);
    const mercanciaOptions = (mercExiste ? `<option value="${esc(deca.descripcion_mercancia)}">${esc(deca.descripcion_mercancia)}</option>` : '') +
      mercList.map(m => `<option value="${esc(m.nombre)}">${esc(m.nombre)}</option>`).join('');

    // Construir opciones con pre-selección
    const clienteOptions = this._clientesActivos.map(c => {
      const dir = [c.direccion, c.poblacion, c.codigo_postal, c.provincia].filter(Boolean).join(', ');
      return `<option value="${c.id}" data-nombre="${esc(c.nombre)}" data-nif="${esc(c.nif)}" data-direccion="${esc(dir)}">${esc(c.nombre)}${c.nif ? ' (' + esc(c.nif) + ')' : ''}</option>`;
    }).join('');

    const formHTML = `
      <form id="deca-form" style="display:flex; flex-direction:column; gap:4px; max-height:65vh; overflow-y:auto; padding-right:4px;">

        <div style="background:var(--warning-bg, #fef3c7); border-radius:8px; padding:8px 12px; margin-bottom:4px;">
          <p style="font-size:12px; color:#92400e; font-weight:600;">Editando: ${esc(deca.referencia)} (v${deca.version})</p>
        </div>

        <p style="font-size:12px; color:var(--gray-500); margin-bottom:4px; font-weight:600; text-transform:uppercase; letter-spacing:0.5px;">Partes intervinientes</p>

        <div class="form-group">
          <label for="deca-cargador">Cargador / Expedidor *</label>
          <div style="display:flex; gap:6px;">
            <select id="deca-cargador" required style="flex:1;">
              <option value="">Seleccionar cargador</option>
              ${clienteOptions}
            </select>
            <button type="button" class="btn btn-sm" onclick="document.getElementById('nuevo-cliente-cargador-box').hidden=false" style="background:var(--primary); color:#fff; border:none; white-space:nowrap; padding:6px 10px; font-size:12px; border-radius:6px; cursor:pointer;">+ Nuevo</button>
          </div>
          <div id="nuevo-cliente-cargador-box" hidden style="margin-top:6px; border:1px dashed var(--primary); border-radius:8px; padding:10px; background:var(--bg-card);">
            <p style="font-size:11px; font-weight:600; color:var(--primary); margin-bottom:6px;">Nuevo cliente (cargador)</p>
            <div style="display:flex; flex-direction:column; gap:6px;">
              <input type="text" id="nuevo-cliente-cargador-nombre" placeholder="Nombre o razón social *" style="font-size:13px;">
              <input type="text" id="nuevo-cliente-cargador-nif" placeholder="NIF / CIF *" style="font-size:13px;">
              <input type="text" id="nuevo-cliente-cargador-direccion" placeholder="Dirección" style="font-size:13px;">
              <div style="display:flex; gap:6px;">
                <input type="text" id="nuevo-cliente-cargador-poblacion" placeholder="Población" style="font-size:13px; flex:1;">
                <input type="text" id="nuevo-cliente-cargador-cp" placeholder="C.P." style="font-size:13px; width:80px;">
              </div>
              <input type="text" id="nuevo-cliente-cargador-provincia" placeholder="Provincia" style="font-size:13px;">
              <div style="display:flex; gap:6px; justify-content:flex-end;">
                <button type="button" class="btn btn-sm" onclick="document.getElementById('nuevo-cliente-cargador-box').hidden=true" style="padding:4px 10px; font-size:12px;">Cancelar</button>
                <button type="button" class="btn btn-sm btn-primary" onclick="Decas._guardarClienteRapido('cargador')" style="padding:4px 10px; font-size:12px;">Guardar</button>
              </div>
            </div>
          </div>
        </div>

        <div class="form-group">
          <label for="deca-destinatario">Destinatario *</label>
          <div style="display:flex; gap:6px;">
            <select id="deca-destinatario" required style="flex:1;">
              <option value="">Seleccionar destinatario</option>
              ${clienteOptions}
            </select>
            <button type="button" class="btn btn-sm" onclick="document.getElementById('nuevo-cliente-destinatario-box').hidden=false" style="background:var(--primary); color:#fff; border:none; white-space:nowrap; padding:6px 10px; font-size:12px; border-radius:6px; cursor:pointer;">+ Nuevo</button>
          </div>
          <div id="nuevo-cliente-destinatario-box" hidden style="margin-top:6px; border:1px dashed var(--primary); border-radius:8px; padding:10px; background:var(--bg-card);">
            <p style="font-size:11px; font-weight:600; color:var(--primary); margin-bottom:6px;">Nuevo cliente (destinatario)</p>
            <div style="display:flex; flex-direction:column; gap:6px;">
              <input type="text" id="nuevo-cliente-destinatario-nombre" placeholder="Nombre o razón social *" style="font-size:13px;">
              <input type="text" id="nuevo-cliente-destinatario-nif" placeholder="NIF / CIF *" style="font-size:13px;">
              <input type="text" id="nuevo-cliente-destinatario-direccion" placeholder="Dirección" style="font-size:13px;">
              <div style="display:flex; gap:6px;">
                <input type="text" id="nuevo-cliente-destinatario-poblacion" placeholder="Población" style="font-size:13px; flex:1;">
                <input type="text" id="nuevo-cliente-destinatario-cp" placeholder="C.P." style="font-size:13px; width:80px;">
              </div>
              <input type="text" id="nuevo-cliente-destinatario-provincia" placeholder="Provincia" style="font-size:13px;">
              <div style="display:flex; gap:6px; justify-content:flex-end;">
                <button type="button" class="btn btn-sm" onclick="document.getElementById('nuevo-cliente-destinatario-box').hidden=true" style="padding:4px 10px; font-size:12px;">Cancelar</button>
                <button type="button" class="btn btn-sm btn-primary" onclick="Decas._guardarClienteRapido('destinatario')" style="padding:4px 10px; font-size:12px;">Guardar</button>
              </div>
            </div>
          </div>
        </div>

        <hr style="border:none; border-top:1px solid var(--gray-200); margin:8px 0;">
        <p style="font-size:12px; color:var(--gray-500); margin-bottom:4px; font-weight:600; text-transform:uppercase; letter-spacing:0.5px;">Datos del envio</p>

        <div class="form-row">
          <div class="form-group">
            <label for="deca-fecha">Fecha de transporte *</label>
            <input type="date" id="deca-fecha" required value="${esc(deca.fecha_transporte)}">
          </div>
          <div class="form-group">
            <label for="deca-hora-carga">Hora de carga</label>
            <input type="time" id="deca-hora-carga" value="${esc(deca.hora_carga)}">
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="deca-origen">Lugar de carga *</label>
            <input type="text" id="deca-origen" required placeholder="Ciudad o dirección" value="${esc(deca.origen)}">
          </div>
          <div class="form-group">
            <label for="deca-destino">Lugar de descarga *</label>
            <input type="text" id="deca-destino" required placeholder="Ciudad o dirección" value="${esc(deca.destino)}">
          </div>
        </div>

        <div class="form-group">
          <label for="deca-mercancia">Naturaleza de la mercancia *</label>
          <select id="deca-mercancia" required>
            <option value="">Seleccionar mercancia</option>
            ${mercanciaOptions}
            <option value="__nueva__">+ Añadir nueva...</option>
          </select>
          <div id="nueva-mercancia-box" hidden style="margin-top:6px; display:flex; gap:6px; align-items:center;">
            <input type="text" id="nueva-mercancia-input" placeholder="Nombre de la mercancia" style="flex:1;">
            <button type="button" class="btn btn-primary btn-sm" id="btn-guardar-mercancia" style="white-space:nowrap; padding:6px 12px;">Guardar</button>
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="deca-cantidad">Cantidad *</label>
            <input type="number" id="deca-cantidad" min="0" step="0.01" required placeholder="0" value="${esc(deca.cantidad || deca.peso)}">
          </div>
          <div class="form-group">
            <label for="deca-unidad">Unidad *</label>
            <select id="deca-unidad" required>
              <option value="">Seleccionar</option>
              <option value="kg">Kilogramos (kg)</option>
              <option value="toneladas">Toneladas</option>
              <option value="litros">Litros</option>
              <option value="m³">Metros cúbicos (m³)</option>
              <option value="palets">Palets</option>
              <option value="unidades">Unidades</option>
              <option value="bultos">Bultos</option>
            </select>
          </div>
        </div>

        <hr style="border:none; border-top:1px solid var(--gray-200); margin:8px 0;">
        <p style="font-size:12px; color:var(--gray-500); margin-bottom:4px; font-weight:600; text-transform:uppercase; letter-spacing:0.5px;">Conductor y vehiculo</p>

        <div class="form-group">
          <label for="deca-conductor">Conductor *</label>
          <select id="deca-conductor" required>
            <option value="">Seleccionar conductor</option>
            ${todosConductores.map(c => `<option value="${c.id}" data-nombre="${esc(c.nombre)} ${esc(c.apellidos)}" data-dni="${esc(c.dni)}">${esc(c.nombre)} ${esc(c.apellidos)}</option>`).join('')}
          </select>
        </div>

        <div class="form-group">
          <label for="deca-vehiculo">Vehiculo *</label>
          <select id="deca-vehiculo" required>
            <option value="">Seleccionar vehiculo</option>
            ${this.vehiculosActivos.map(v => `<option value="${v.id}" data-matricula="${esc(v.matricula)}" data-num-autorizacion="${esc(v.num_autorizacion)}">${esc(v.matricula)}${v.marca ? ' -- ' + esc(v.marca) : ''}${v.modelo ? ' ' + esc(v.modelo) : ''}</option>`).join('')}
          </select>
        </div>

        <div class="form-group">
          <label for="deca-remolque">Remolque</label>
          <select id="deca-remolque">
            <option value="">Sin remolque</option>
            ${this.remolquesActivos.map(r => `<option value="${r.id}" data-matricula="${esc(r.matricula)}">${esc(r.matricula)}${r.marca ? ' -- ' + esc(r.marca) : ''}${r.modelo ? ' ' + esc(r.modelo) : ''}</option>`).join('')}
          </select>
        </div>

        <div id="deca-form-error" class="error-msg" hidden></div>
      </form>
    `;

    showModal('Editar DeCA', formHTML, `
      <button class="btn btn-secondary" onclick="closeModal()">Cancelar</button>
      <button class="btn btn-primary" id="deca-form-submit" style="background:#f59e0b;">
        <span class="btn-text">Previsualizar cambios</span>
        <span class="btn-spinner" hidden></span>
      </button>
    `);

    // Pre-seleccionar los dropdowns con los valores actuales
    const setCargador = document.getElementById('deca-cargador');
    const setDestinatario = document.getElementById('deca-destinatario');
    const setConductor = document.getElementById('deca-conductor');
    const setVehiculo = document.getElementById('deca-vehiculo');
    const setRemolque = document.getElementById('deca-remolque');

    if (deca.cargador_id && setCargador) setCargador.value = deca.cargador_id;
    if (deca.destinatario_id && setDestinatario) setDestinatario.value = deca.destinatario_id;
    if (deca.conductor_id && setConductor) setConductor.value = deca.conductor_id;
    if (deca.vehiculo_id && setVehiculo) setVehiculo.value = deca.vehiculo_id;
    if (deca.remolque_id && setRemolque) setRemolque.value = deca.remolque_id;

    // Pre-seleccionar mercancía
    const setMercancia = document.getElementById('deca-mercancia');
    if (deca.descripcion_mercancia && setMercancia) setMercancia.value = deca.descripcion_mercancia;

    // Pre-seleccionar unidad
    const setUnidad = document.getElementById('deca-unidad');
    if (setUnidad) {
      const unidadVal = deca.unidad || (deca.peso ? 'kg' : '');
      if (unidadVal) setUnidad.value = unidadVal;
    }

    document.getElementById('deca-form-submit').addEventListener('click', () => this.previsualizarEdicion(decaId));
    this._setupMercanciaSelector();
    this._setupAutocompleteMunicipios();
  },

  // ====== PREVISUALIZAR CAMBIOS ANTES DE GUARDAR ======
  previsualizarEdicion(decaId) {
    const form = document.getElementById('deca-form');
    if (!form.reportValidity()) return;

    const orig = this._editOriginal;
    if (!orig) { showToast('Error: datos originales no encontrados', 'error'); return; }

    // Recoger datos nuevos del formulario
    const cargadorSelect = document.getElementById('deca-cargador');
    const destinatarioSelect = document.getElementById('deca-destinatario');
    const conductorSelect = document.getElementById('deca-conductor');
    const vehiculoSelect = document.getElementById('deca-vehiculo');
    const remolqueSelect = document.getElementById('deca-remolque');

    const cargadorOption = cargadorSelect.selectedOptions[0];
    const destinatarioOption = destinatarioSelect.selectedOptions[0];
    const conductorOption = conductorSelect.selectedOptions[0];
    const vehiculoOption = vehiculoSelect.selectedOptions[0];
    const remolqueOption = remolqueSelect.selectedOptions[0];

    this._editNewData = {
      fecha_transporte: document.getElementById('deca-fecha').value,
      hora_carga: document.getElementById('deca-hora-carga').value || null,
      origen: document.getElementById('deca-origen').value.trim(),
      destino: document.getElementById('deca-destino').value.trim(),
      descripcion_mercancia: this._getMercanciaValue(),
      cantidad: document.getElementById('deca-cantidad').value ? parseFloat(document.getElementById('deca-cantidad').value) : null,
      unidad: document.getElementById('deca-unidad').value || null,
      cargador_id: cargadorSelect.value,
      nombre_cargador: cargadorOption?.dataset.nombre || '',
      nif_cargador: cargadorOption?.dataset.nif || '',
      direccion_cargador: cargadorOption?.dataset.direccion || '',
      destinatario_id: destinatarioSelect.value,
      nombre_destinatario: destinatarioOption?.dataset.nombre || '',
      nif_destinatario: destinatarioOption?.dataset.nif || '',
      direccion_destinatario: destinatarioOption?.dataset.direccion || '',
      vehiculo_id: vehiculoSelect.value,
      matricula_vehiculo: vehiculoOption?.dataset.matricula || '',
      num_autorizacion: vehiculoOption?.dataset.numAutorizacion || '',
      remolque_id: remolqueSelect.value || null,
      matricula_remolque: remolqueOption?.dataset.matricula || null,
      conductor_id: conductorSelect.value,
      nombre_conductor: conductorOption?.dataset.nombre || '',
      dni_conductor: conductorOption?.dataset.dni || '',
    };

    // Campos que se comparan (etiqueta legible + campo DB)
    const camposComparar = [
      { key: 'nombre_cargador', label: 'Cargador' },
      { key: 'nif_cargador', label: 'NIF Cargador' },
      { key: 'direccion_cargador', label: 'Dir. Cargador' },
      { key: 'nombre_destinatario', label: 'Destinatario' },
      { key: 'nif_destinatario', label: 'NIF Destinatario' },
      { key: 'direccion_destinatario', label: 'Dir. Destinatario' },
      { key: 'fecha_transporte', label: 'Fecha transporte' },
      { key: 'hora_carga', label: 'Hora carga' },
      { key: 'origen', label: 'Lugar de carga' },
      { key: 'destino', label: 'Lugar de descarga' },
      { key: 'descripcion_mercancia', label: 'Mercancia' },
      { key: 'cantidad', label: 'Cantidad' },
      { key: 'unidad', label: 'Unidad' },
      { key: 'nombre_conductor', label: 'Conductor' },
      { key: 'dni_conductor', label: 'DNI Conductor' },
      { key: 'matricula_vehiculo', label: 'Vehiculo' },
      { key: 'num_autorizacion', label: 'N. autorizacion' },
      { key: 'matricula_remolque', label: 'Remolque' },
    ];

    // Detectar cambios
    const cambios = [];
    for (const c of camposComparar) {
      const antes = String(orig[c.key] ?? '');
      const despues = String(this._editNewData[c.key] ?? '');
      if (antes !== despues) {
        cambios.push({ key: c.key, label: c.label, antes, despues });
      }
    }

    // También guardar cambios de IDs (cargador_id, destinatario_id, etc.) para el UPDATE
    const idCampos = ['cargador_id', 'destinatario_id', 'vehiculo_id', 'remolque_id', 'conductor_id'];
    for (const k of idCampos) {
      const antes = String(orig[k] ?? '');
      const despues = String(this._editNewData[k] ?? '');
      if (antes !== despues) {
        // Si ya no está en cambios (por el campo visible), añadirlo
        if (!cambios.find(c => c.key === k)) {
          cambios.push({ key: k, label: k, antes, despues });
        }
      }
    }

    if (cambios.length === 0) {
      showToast('No hay cambios que guardar', 'info');
      return;
    }

    this._editCambios = cambios;

    // Mostrar resumen de cambios
    const cambiosHTML = cambios
      .filter(c => !c.key.endsWith('_id')) // No mostrar IDs al usuario
      .map(c => `
        <div style="padding:8px 0; border-bottom:1px solid var(--gray-100);">
          <span style="font-size:11px; color:var(--gray-500); font-weight:600;">${c.label}</span>
          <div style="display:flex; align-items:center; gap:6px; margin-top:2px;">
            <span style="font-size:12px; color:var(--danger); text-decoration:line-through;">${esc(c.antes) || '(vacio)'}</span>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--gray-400)" stroke-width="2"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
            <span style="font-size:12px; color:#059669; font-weight:600;">${esc(c.despues) || '(vacio)'}</span>
          </div>
        </div>
      `).join('');

    showModal('Confirmar cambios', `
      <div style="display:flex; flex-direction:column; gap:8px;">
        <div style="background:var(--warning-bg, #fef3c7); border-radius:8px; padding:10px 12px;">
          <p style="font-size:12px; color:#92400e; font-weight:600;">${esc(orig.referencia)} -- Version ${orig.version} a ${orig.version + 1}</p>
          <p style="font-size:11px; color:#92400e;">${cambios.filter(c => !c.key.endsWith('_id')).length} campo(s) modificado(s)</p>
        </div>
        <div style="background:var(--gray-50); border-radius:10px; padding:12px; max-height:40vh; overflow-y:auto;">
          ${cambiosHTML}
        </div>
        <div id="deca-edit-error" class="error-msg" hidden></div>
      </div>
    `, `
      <button class="btn btn-secondary" onclick="Decas.showEditForm('${decaId}')">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 18l-6-6 6-6"/></svg>
        Volver
      </button>
      <button class="btn btn-primary" id="deca-edit-confirm" style="background:#f59e0b;">
        <span class="btn-text">Guardar cambios</span>
        <span class="btn-spinner" hidden></span>
      </button>
    `);

    document.getElementById('deca-edit-confirm').addEventListener('click', () => this.editarDeca(decaId));
  },

  // ====== GUARDAR EDICIÓN CON HISTORIAL ======
  async editarDeca(decaId) {
    const btn = document.getElementById('deca-edit-confirm');
    const errorEl = document.getElementById('deca-edit-error');
    if (!btn) return;
    if (errorEl) errorEl.hidden = true;

    btn.disabled = true;
    btn.querySelector('.btn-text').textContent = 'Guardando...';
    btn.querySelector('.btn-spinner').hidden = false;

    try {
      const orig = this._editOriginal;
      const newData = this._editNewData;
      const cambios = this._editCambios;
      if (!orig || !newData || !cambios || cambios.length === 0) {
        throw new Error('No hay datos de edición');
      }

      const nuevaVersion = (orig.version || 1) + 1;
      const modificadoPor = Auth.currentProfile.id;

      // 1. Insertar registros de historial (uno por campo cambiado)
      for (const c of cambios) {
        const histRecord = {
          deca_id: decaId,
          version: nuevaVersion,
          campo: c.key,
          valor_anterior: c.antes || null,
          valor_nuevo: c.despues || null,
          modificado_por: modificadoPor,
        };
        const { error: hErr } = await sbInsert('deca_historial', histRecord);
        if (hErr) {
          console.error('[DeCA] Error guardando historial campo ' + c.key + ':', hErr);
          // Continuar con los demás, no bloquear la edición
        }
      }

      // 2. Actualizar la DeCA con los nuevos valores
      const updateRecord = {
        fecha_transporte: newData.fecha_transporte,
        hora_carga: newData.hora_carga,
        origen: newData.origen,
        destino: newData.destino,
        descripcion_mercancia: newData.descripcion_mercancia,
        cantidad: newData.cantidad,
        unidad: newData.unidad,
        cargador_id: newData.cargador_id,
        nombre_cargador: newData.nombre_cargador,
        nif_cargador: newData.nif_cargador,
        direccion_cargador: newData.direccion_cargador,
        destinatario_id: newData.destinatario_id,
        nombre_destinatario: newData.nombre_destinatario,
        nif_destinatario: newData.nif_destinatario,
        direccion_destinatario: newData.direccion_destinatario,
        vehiculo_id: newData.vehiculo_id,
        matricula_vehiculo: newData.matricula_vehiculo,
        num_autorizacion: newData.num_autorizacion || null,
        remolque_id: newData.remolque_id,
        matricula_remolque: newData.matricula_remolque,
        conductor_id: newData.conductor_id,
        nombre_conductor: newData.nombre_conductor,
        dni_conductor: newData.dni_conductor,
        version: nuevaVersion,
        estado: 'modificado',
      };

      const { error: uErr } = await sbUpdate('decas', 'id=eq.' + decaId, updateRecord);
      if (uErr) throw new Error(uErr.message);


      // Limpiar datos temporales
      this._editOriginal = null;
      this._editNewData = null;
      this._editCambios = null;

      closeModal();
      showToast(`DeCA ${orig.referencia} actualizada (v${nuevaVersion})`);
      await this.loadDecas();

      // Enviar versión modificada por email en segundo plano
      const decaActualizada = this.list.find(x => x.id === decaId);
      if (decaActualizada) this._enviarPorEmail(decaActualizada);

    } catch (err) {
      console.error('[DeCA] Error editando:', err);
      if (errorEl && errorEl.isConnected) {
        errorEl.textContent = err.message;
        errorEl.hidden = false;
      } else {
        showToast('Error: ' + err.message, 'error');
      }
    } finally {
      if (btn && btn.isConnected) {
        btn.disabled = false;
        const txt = btn.querySelector('.btn-text');
        const sp = btn.querySelector('.btn-spinner');
        if (txt) txt.textContent = 'Guardar cambios';
        if (sp) sp.hidden = true;
      }
    }
  },

  // ====== CAMBIAR ESTADO (finalizar / anular) ======
  async cambiarEstado(decaId, nuevoEstado) {
    const labels = { finalizado: 'finalizar', anulado: 'anular' };
    const label = labels[nuevoEstado] || nuevoEstado;

    // Si es anulación, pedir motivo obligatorio
    if (nuevoEstado === 'anulado') {
      this._showAnulacionModal(decaId);
      return;
    }

    confirmAction(`¿Seguro que quieres ${label} esta DeCA? Esta acción no se puede deshacer.`, async () => {
      try {
        const updates = { estado: nuevoEstado };
        if (nuevoEstado === 'finalizado') {
          updates.fecha_fin_servicio = new Date().toISOString();
        }

        const { error } = await sbUpdate('decas', 'id=eq.' + decaId, updates);

        if (error) throw new Error(error.message);

        // Registrar en historial
        const deca = this.list.find(x => x.id === decaId);
        sbInsert('deca_historial', {
          deca_id: decaId,
          version: deca?.version || 1,
          campo: 'finalizacion',
          valor_anterior: deca?.estado || 'activo',
          valor_nuevo: 'finalizado',
          modificado_por: Auth.currentProfile.id,
        }).catch(e => console.error('[Historial] Error finalizacion:', e));

        showToast('DeCA finalizada');
        closeModal();
        await this.loadDecas();
      } catch (err) {
        showToast('Error: ' + err.message, 'error');
      }
    });
  },

  // ====== MODAL MOTIVO DE ANULACIÓN ======
  _showAnulacionModal(decaId) {
    showModal('Anular DeCA', `
      <p style="font-size:13px; color:var(--gray-600); margin-bottom:12px;">
        Introduce el motivo de anulación. Este motivo quedará reflejado en el PDF de la DeCA y es obligatorio por ley.
      </p>
      <div class="form-group">
        <label for="motivo-anulacion">Motivo de anulación *</label>
        <textarea id="motivo-anulacion" rows="3" required placeholder="Ej: Error en los datos del destinatario, carga cancelada por el cliente..." style="width:100%; resize:vertical;"></textarea>
      </div>
    `, `
      <button class="btn btn-secondary" onclick="closeModal()">Cancelar</button>
      <button class="btn btn-danger" id="btn-confirmar-anulacion">Confirmar anulación</button>
    `);

    document.getElementById('btn-confirmar-anulacion').addEventListener('click', async () => {
      const motivo = document.getElementById('motivo-anulacion').value.trim();
      if (!motivo) {
        showToast('El motivo de anulación es obligatorio', 'error');
        document.getElementById('motivo-anulacion').focus();
        return;
      }

      try {
        const updates = {
          estado: 'anulado',
          motivo_anulacion: motivo,
        };

        const { error } = await sbUpdate('decas', 'id=eq.' + decaId, updates);
        if (error) throw new Error(error.message);

        // Registrar en historial
        const deca = this.list.find(x => x.id === decaId);
        sbInsert('deca_historial', {
          deca_id: decaId,
          version: deca?.version || 1,
          campo: 'anulacion',
          valor_anterior: deca?.estado || 'activo',
          valor_nuevo: motivo,
          modificado_por: Auth.currentProfile.id,
        }).catch(e => console.error('[Historial] Error anulacion:', e));

        showToast('DeCA anulada');
        closeModal();
        await this.loadDecas();
      } catch (err) {
        showToast('Error: ' + err.message, 'error');
      }
    });
  },

  // ====== HELPER: Obtener valor de mercancía del formulario ======
  _getMercanciaValue() {
    const select = document.getElementById('deca-mercancia');
    if (!select) return '';
    if (select.value === '__nueva__') {
      const input = document.getElementById('nueva-mercancia-input');
      return input ? input.value.trim() : '';
    }
    return select.value;
  },

  // ====== HELPER: Setup selector mercancía con "Añadir nueva" ======
  _setupMercanciaSelector() {
    const select = document.getElementById('deca-mercancia');
    if (!select) return;

    select.addEventListener('change', () => {
      const box = document.getElementById('nueva-mercancia-box');
      if (select.value === '__nueva__') {
        box.hidden = false;
        document.getElementById('nueva-mercancia-input').focus();
        select.setCustomValidity('Guarda la nueva mercancia o selecciona una existente');
      } else {
        box.hidden = true;
        select.setCustomValidity('');
      }
    });

    const btnGuardar = document.getElementById('btn-guardar-mercancia');
    if (btnGuardar) {
      btnGuardar.addEventListener('click', async () => {
        const input = document.getElementById('nueva-mercancia-input');
        const nombre = input.value.trim();
        if (!nombre) { input.focus(); return; }

        try {
          const { error } = await sbInsert('mercancias', { nombre });
          if (error) throw new Error(error.message);

          // Añadir al select antes de "Añadir nueva..."
          const addNewOpt = select.querySelector('option[value="__nueva__"]');
          const newOpt = document.createElement('option');
          newOpt.value = nombre;
          newOpt.textContent = nombre;
          select.insertBefore(newOpt, addNewOpt);
          select.value = nombre;
          select.setCustomValidity('');
          document.getElementById('nueva-mercancia-box').hidden = true;
          input.value = '';
          showToast('Mercancia guardada');
        } catch (err) {
          showToast('Error: ' + err.message, 'error');
        }
      });
    }
  },

  // ====== AUTOCOMPLETE MUNICIPIOS ======
  _setupAutocompleteMunicipios() {
    if (typeof MUNICIPIOS === 'undefined') return;
    const inputs = document.querySelectorAll('#deca-origen, #deca-destino');
    inputs.forEach(input => {
      // Wrap input in .ac-wrapper for positioning
      const wrapper = document.createElement('div');
      wrapper.className = 'ac-wrapper';
      input.parentNode.insertBefore(wrapper, input);
      wrapper.appendChild(input);

      // Create dropdown list
      const list = document.createElement('div');
      list.className = 'ac-list';
      wrapper.appendChild(list);

      let activeIdx = -1;

      const showSuggestions = (val) => {
        list.innerHTML = '';
        activeIdx = -1;
        if (val.length < 2) { list.classList.remove('active'); return; }
        const q = val.toLowerCase();
        const matches = [];
        for (let i = 0; i < MUNICIPIOS.length && matches.length < 8; i++) {
          if (MUNICIPIOS[i].toLowerCase().includes(q)) matches.push(MUNICIPIOS[i]);
        }
        if (!matches.length) { list.classList.remove('active'); return; }
        matches.forEach((m, idx) => {
          const div = document.createElement('div');
          div.className = 'ac-item';
          // Highlight matching text
          const li = m.toLowerCase();
          const pos = li.indexOf(q);
          div.innerHTML = m.substring(0, pos) + '<mark>' + m.substring(pos, pos + q.length) + '</mark>' + m.substring(pos + q.length);
          div.addEventListener('mousedown', (e) => {
            e.preventDefault(); // prevent blur before click registers
            input.value = m;
            list.classList.remove('active');
          });
          list.appendChild(div);
        });
        list.classList.add('active');
      };

      input.addEventListener('input', () => showSuggestions(input.value.trim()));
      input.addEventListener('focus', () => { if (input.value.trim().length >= 2) showSuggestions(input.value.trim()); });
      input.addEventListener('blur', () => { setTimeout(() => list.classList.remove('active'), 150); });

      // Keyboard navigation
      input.addEventListener('keydown', (e) => {
        const items = list.querySelectorAll('.ac-item');
        if (!items.length || !list.classList.contains('active')) return;
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          activeIdx = Math.min(activeIdx + 1, items.length - 1);
          items.forEach((it, i) => it.classList.toggle('ac-active', i === activeIdx));
          items[activeIdx].scrollIntoView({ block: 'nearest' });
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          activeIdx = Math.max(activeIdx - 1, 0);
          items.forEach((it, i) => it.classList.toggle('ac-active', i === activeIdx));
          items[activeIdx].scrollIntoView({ block: 'nearest' });
        } else if (e.key === 'Enter' && activeIdx >= 0) {
          e.preventDefault();
          input.value = items[activeIdx].textContent;
          list.classList.remove('active');
        } else if (e.key === 'Escape') {
          list.classList.remove('active');
        }
      });
    });
  },

  // ====== HELPER: Guardar cliente rápido desde formulario DeCA ======
  async _guardarClienteRapido(tipo) {
    const nombre = document.getElementById(`nuevo-cliente-${tipo}-nombre`).value.trim();
    const nif = document.getElementById(`nuevo-cliente-${tipo}-nif`).value.trim();
    const direccion = document.getElementById(`nuevo-cliente-${tipo}-direccion`).value.trim();
    const poblacion = document.getElementById(`nuevo-cliente-${tipo}-poblacion`).value.trim();
    const codigo_postal = document.getElementById(`nuevo-cliente-${tipo}-cp`).value.trim();
    const provincia = document.getElementById(`nuevo-cliente-${tipo}-provincia`).value.trim();

    if (!nombre || !nif) {
      showToast('Nombre y NIF son obligatorios', 'error');
      if (!nombre) document.getElementById(`nuevo-cliente-${tipo}-nombre`).focus();
      else document.getElementById(`nuevo-cliente-${tipo}-nif`).focus();
      return;
    }

    try {
      const { data, error } = await sbInsert('clientes', {
        nombre,
        nif,
        direccion: direccion || null,
        poblacion: poblacion || null,
        codigo_postal: codigo_postal || null,
        provincia: provincia || null,
        activo: true
      });

      if (error) throw new Error(error.message);
      const cliente = Array.isArray(data) ? data[0] : data;
      if (!cliente) throw new Error('No se recibió el cliente creado');

      // Construir string de dirección igual que clienteOptions
      const dir = [cliente.direccion, cliente.poblacion, cliente.codigo_postal, cliente.provincia].filter(Boolean).join(', ');

      // Crear nueva opción HTML
      const optHTML = `<option value="${cliente.id}" data-nombre="${esc(cliente.nombre)}" data-nif="${esc(cliente.nif || '')}" data-direccion="${esc(dir)}">${esc(cliente.nombre)}${cliente.nif ? ' (' + esc(cliente.nif) + ')' : ''}</option>`;

      // Añadir a AMBOS selectores (cargador y destinatario)
      const selCargador = document.getElementById('deca-cargador');
      const selDestinatario = document.getElementById('deca-destinatario');
      if (selCargador) selCargador.insertAdjacentHTML('beforeend', optHTML);
      if (selDestinatario) selDestinatario.insertAdjacentHTML('beforeend', optHTML);

      // Auto-seleccionar en el selector que lo pidió
      const targetSelect = document.getElementById(`deca-${tipo}`);
      if (targetSelect) targetSelect.value = cliente.id;

      // Ocultar mini-formulario y limpiar campos
      document.getElementById(`nuevo-cliente-${tipo}-box`).hidden = true;
      document.getElementById(`nuevo-cliente-${tipo}-nombre`).value = '';
      document.getElementById(`nuevo-cliente-${tipo}-nif`).value = '';
      document.getElementById(`nuevo-cliente-${tipo}-direccion`).value = '';
      document.getElementById(`nuevo-cliente-${tipo}-poblacion`).value = '';
      document.getElementById(`nuevo-cliente-${tipo}-cp`).value = '';
      document.getElementById(`nuevo-cliente-${tipo}-provincia`).value = '';

      // Actualizar caché interna
      if (this._clientesActivos) {
        this._clientesActivos.push(cliente);
      }

      showToast(`Cliente "${esc(nombre)}" creado correctamente`);
    } catch (err) {
      showToast('Error creando cliente: ' + err.message, 'error');
    }
  },

  async _generarPDFConDatos(d) {
    try {
      // Verificar que jsPDF esta disponible (hasta 5 intentos)
      if (typeof window.jspdf === 'undefined') {
        showToast('Cargando generador de PDF...', 'info');
        for (let i = 0; i < 5; i++) {
          await new Promise(r => setTimeout(r, 1000));
          if (typeof window.jspdf !== 'undefined') break;
        }
        if (typeof window.jspdf === 'undefined') {
          showToast('Error: jsPDF no disponible. Recarga la página.', 'error');
          return null;
        }
      }

      const { jsPDF } = window.jspdf;
      const doc = new jsPDF('p', 'mm', 'a4');

      // Metadatos del PDF (requisito Resolución BOE-A-2026-12784)
      doc.setProperties({
        title: 'DeCA ' + (d.referencia || ''),
        subject: (d.origen || '') + ' → ' + (d.destino || ''),
        author: 'Lotramos SL - DeCA Manager',
        creator: 'DeCA Manager',
        keywords: 'DeCA, transporte, Lotramos SL, ' + (d.referencia || ''),
      });

      const pw = 210; // page width
      const m = 14;   // margin
      const cw = pw - m * 2; // content width
      let y = 0;

      // Colores
      const PRIMARY = [26, 86, 219];
      const DARK = [30, 30, 30];
      const GRAY = [120, 120, 120];
      const LIGHT_BG = [245, 247, 252];
      const WHITE = [255, 255, 255];

      // ========== CABECERA — banda de color ==========
      doc.setFillColor(...PRIMARY);
      doc.rect(0, 0, pw, 28, 'F');
      doc.setTextColor(...WHITE);
      doc.setFontSize(16);
      doc.setFont('helvetica', 'bold');
      doc.text('DOCUMENTO DE CONTROL', pw / 2, 12, { align: 'center' });
      doc.setFontSize(11);
      doc.text('Documento Electronico de Control Administrativo (DeCA)', pw / 2, 19, { align: 'center' });
      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');
      doc.text('Conforme a Orden FOM/2861/2012 mod. por Orden TRM/282/2026 y Ley 9/2025 de Movilidad Sostenible', pw / 2, 25, { align: 'center' });

      y = 33;

      // ========== BLOQUE EMPRESA TRANSPORTISTA ==========
      doc.setFillColor(...LIGHT_BG);
      doc.roundedRect(m, y, cw, 22, 2, 2, 'F');
      doc.setTextColor(...DARK);
      doc.setFontSize(12);
      doc.setFont('helvetica', 'bold');
      doc.text(this.EMPRESA.nombre, m + 4, y + 7);
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...GRAY);
      doc.text(`NIF: ${this.EMPRESA.nif}`, m + 4, y + 13);
      doc.text(this.EMPRESA.direccion, m + 4, y + 18);
      // Referencia y version a la derecha
      doc.setTextColor(...DARK);
      doc.setFontSize(9);
      doc.setFont('helvetica', 'bold');
      doc.text(`Ref: ${d.referencia || '--'}`, pw - m - 4, y + 7, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...GRAY);
      doc.text(`Version: ${d.version || 1}`, pw - m - 4, y + 13, { align: 'right' });
      if (d.num_autorizacion) {
        doc.text(`Aut: ${d.num_autorizacion}`, pw - m - 4, y + 18, { align: 'right' });
      }

      y += 27;

      // ========== HELPERS ==========
      const sectionTitle = (title) => {
        doc.setFillColor(...PRIMARY);
        doc.rect(m, y, cw, 7, 'F');
        doc.setTextColor(...WHITE);
        doc.setFontSize(9);
        doc.setFont('helvetica', 'bold');
        doc.text(title, m + 3, y + 5);
        doc.setTextColor(...DARK);
        doc.setFont('helvetica', 'normal');
        y += 10;
      };

      const row = (label, value, x, w) => {
        doc.setFontSize(7.5);
        doc.setTextColor(...GRAY);
        doc.text(label, x, y);
        doc.setFontSize(9.5);
        doc.setTextColor(...DARK);
        doc.setFont('helvetica', 'bold');
        doc.text(String(value || '--'), x, y + 4.5, { maxWidth: w || 75 });
        doc.setFont('helvetica', 'normal');
      };

      const col1 = m + 3;
      const col2 = m + cw / 2 + 2;
      const halfW = cw / 2 - 6;

      const fecha = d.fecha_transporte
        ? new Date(d.fecha_transporte).toLocaleDateString('es-ES', { day: '2-digit', month: 'long', year: 'numeric' })
        : '--';

      // ========== SECCION: PARTES INTERVINIENTES ==========
      sectionTitle('PARTES INTERVINIENTES');

      // Cargador contractual / Expedidor
      doc.setFontSize(8);
      doc.setTextColor(...PRIMARY);
      doc.setFont('helvetica', 'bold');
      doc.text('Cargador contractual / Expedidor', col1, y);
      doc.setFont('helvetica', 'normal');
      y += 4;
      row('Nombre / Razon social', d.nombre_cargador, col1, halfW);
      row('NIF', d.nif_cargador, col2, halfW);
      y += 8;
      row('Direccion', d.direccion_cargador, col1, cw - 6);
      y += 10;

      // Destinatario
      doc.setFontSize(8);
      doc.setTextColor(...PRIMARY);
      doc.setFont('helvetica', 'bold');
      doc.text('Destinatario', col1, y);
      doc.setFont('helvetica', 'normal');
      y += 4;
      row('Nombre / Razon social', d.nombre_destinatario, col1, halfW);
      row('NIF', d.nif_destinatario, col2, halfW);
      y += 8;
      row('Direccion', d.direccion_destinatario, col1, cw - 6);
      y += 10;

      // Transportista efectivo
      doc.setFontSize(8);
      doc.setTextColor(...PRIMARY);
      doc.setFont('helvetica', 'bold');
      doc.text('Transportista efectivo', col1, y);
      doc.setFont('helvetica', 'normal');
      y += 4;
      row('Nombre / Razon social', d.empresa, col1, halfW);
      row('NIF', d.nif_empresa, col2, halfW);
      y += 8;
      row('Direccion', this.EMPRESA.direccion, col1, cw - 6);
      y += 12;

      // ========== SECCION: ENVIO ==========
      sectionTitle('ENVIO');

      row('Lugar de carga', d.origen, col1, halfW);
      row('Lugar de descarga', d.destino, col2, halfW);
      y += 8;
      row('Fecha de transporte', fecha, col1, halfW);
      row('Hora de carga', d.hora_carga || '--', col2, halfW);
      y += 8;
      row('Naturaleza de la mercancia', d.descripcion_mercancia, col1, cw - 6);
      y += 8;
      const cantidadStr = d.cantidad ? Number(d.cantidad).toLocaleString('es-ES') + (d.unidad ? ' ' + d.unidad : '') : (d.peso ? Number(d.peso).toLocaleString('es-ES') + ' kg' : '--');
      row('Cantidad', cantidadStr, col1, halfW);
      y += 8;
      row('N. expedicion', d.num_expedicion || d.referencia || '--', col1, halfW);
      y += 12;

      // ========== SECCION: VEHICULO ==========
      sectionTitle('VEHICULO');

      row('Matricula vehiculo', d.matricula_vehiculo, col1, halfW);
      row('Matricula remolque', d.matricula_remolque || 'N/A', col2, halfW);
      y += 8;
      row('N. autorizacion', d.num_autorizacion || '--', col1, halfW);
      y += 8;
      row('Conductor', d.nombre_conductor, col1, halfW);
      row('DNI / NIE', d.dni_conductor, col2, halfW);
      y += 14;

      // ========== CODIGO QR ==========
      const qrUrl = d.qr_code || `https://deca-manager.netlify.app/deca.html?ref=${d.referencia}`;
      if (typeof QRious !== 'undefined') {
        try {
          const qr = new QRious({ value: qrUrl, size: 400, level: 'M' });
          const qrData = qr.toDataURL('image/png');
          const qrSize = 30;
          const qrX = pw / 2 - qrSize / 2;
          doc.addImage(qrData, 'PNG', qrX, y, qrSize, qrSize);
          doc.setFontSize(7);
          doc.setTextColor(...GRAY);
          doc.text('Escanear para verificar y descargar el documento', pw / 2, y + qrSize + 4, { align: 'center' });
          doc.text(qrUrl, pw / 2, y + qrSize + 8, { align: 'center' });
        } catch (qrErr) {
          console.warn('Error generando QR:', qrErr);
        }
      }

      // ========== ANULACIÓN (si estado anulado) ==========
      if (d.estado === 'anulado') {
        // Marca de agua diagonal ANULADA
        doc.saveGraphicsState();
        doc.setGState(new doc.GState({ opacity: 0.15 }));
        doc.setTextColor(220, 40, 40);
        doc.setFontSize(60);
        doc.setFont('helvetica', 'bold');
        doc.text('ANULADA', pw / 2, 150, { align: 'center', angle: 45 });
        doc.restoreGraphicsState();

        // Bloque motivo de anulación
        if (d.motivo_anulacion) {
          y += 46; // después del QR
          if (y > 240) { doc.addPage(); y = 20; }
          doc.setFillColor(220, 40, 40);
          doc.rect(m, y, cw, 7, 'F');
          doc.setTextColor(...WHITE);
          doc.setFontSize(9);
          doc.setFont('helvetica', 'bold');
          doc.text('MOTIVO DE ANULACION', m + 3, y + 5);
          y += 10;
          doc.setTextColor(...DARK);
          doc.setFontSize(9);
          doc.setFont('helvetica', 'normal');
          const motivoLines = doc.splitTextToSize(d.motivo_anulacion, cw - 6);
          doc.text(motivoLines, m + 3, y);
          y += motivoLines.length * 5 + 4;
        }
      }

      // ========== FINALIZADA (si estado finalizado) ==========
      if (d.estado === 'finalizado') {
        doc.saveGraphicsState();
        doc.setGState(new doc.GState({ opacity: 0.13 }));
        doc.setTextColor(13, 148, 104);
        doc.setFontSize(55);
        doc.setFont('helvetica', 'bold');
        doc.text('FINALIZADA', pw / 2, 150, { align: 'center', angle: 45 });
        doc.restoreGraphicsState();
      }

      // ========== DATOS CORREGIDOS (si version > 1) ==========
      if (d.version && d.version > 1) {
        try {
          const { data: historial } = await sbSelect('deca_historial',
            `select=*&deca_id=eq.${d.id}&order=version.asc,created_at.asc`);
          const registros = historial || [];

          if (registros.length > 0) {
            const campoLabel = {
              nombre_cargador: 'Cargador', nif_cargador: 'NIF Cargador',
              direccion_cargador: 'Dir. Cargador', nombre_destinatario: 'Destinatario',
              nif_destinatario: 'NIF Destinatario', direccion_destinatario: 'Dir. Destinatario',
              fecha_transporte: 'Fecha transporte', hora_carga: 'Hora carga',
              origen: 'Lugar de carga', destino: 'Lugar de descarga',
              descripcion_mercancia: 'Mercancia', cantidad: 'Cantidad', unidad: 'Unidad',
              nombre_conductor: 'Conductor', dni_conductor: 'DNI Conductor',
              matricula_vehiculo: 'Vehiculo', matricula_remolque: 'Remolque',
            };

            y += 46; // Después del QR

            if (y > 240) { doc.addPage(); y = 20; }

            // Título sección naranja
            doc.setFillColor(220, 120, 20);
            doc.rect(m, y, cw, 7, 'F');
            doc.setTextColor(...WHITE);
            doc.setFontSize(9);
            doc.setFont('helvetica', 'bold');
            doc.text('DATOS CORREGIDOS', m + 3, y + 5);
            y += 10;

            // Cabecera tabla
            doc.setFillColor(245, 245, 245);
            doc.rect(m, y - 1, cw, 6, 'F');
            doc.setTextColor(...DARK);
            doc.setFontSize(7);
            doc.setFont('helvetica', 'bold');
            doc.text('V.', m + 2, y + 3);
            doc.text('Campo', m + 12, y + 3);
            doc.text('Valor anterior', m + 55, y + 3);
            doc.text('Valor nuevo', m + 120, y + 3);
            doc.setFont('helvetica', 'normal');
            y += 7;

            for (const h of registros) {
              if (h.campo && h.campo.endsWith('_id')) continue;
              if (y > 272) { doc.addPage(); y = 20; }

              doc.setDrawColor(230, 230, 230);
              doc.line(m, y - 1, pw - m, y - 1);
              doc.setFontSize(7);
              doc.setTextColor(...DARK);
              doc.text(String(h.version), m + 2, y + 3);
              doc.text(campoLabel[h.campo] || h.campo, m + 12, y + 3);
              doc.setTextColor(180, 60, 60);
              doc.text(String(h.valor_anterior || '(vacio)'), m + 55, y + 3, { maxWidth: 60 });
              doc.setTextColor(20, 130, 80);
              doc.text(String(h.valor_nuevo || '(vacio)'), m + 120, y + 3, { maxWidth: 60 });
              y += 6;
            }
          }
        } catch (histErr) {
          console.warn('Error cargando historial para PDF:', histErr);
        }
      }

      // ========== PIE DE PAGINA ==========
      const totalPages = doc.internal.getNumberOfPages();
      for (let p = 1; p <= totalPages; p++) {
        doc.setPage(p);
        const footerY = 272;
        doc.setDrawColor(200, 200, 200);
        doc.line(m, footerY, pw - m, footerY);

        // Linea 1: texto legal de cumplimiento normativo
        doc.setFontSize(6);
        doc.setTextColor(130, 130, 130);
        const legalLine1 = 'Documento de Control Administrativo (DeCA) emitido conforme a la Orden FOM/2861/2012, de 13 de diciembre,';
        const legalLine2 = 'modificada por la Orden TRM/282/2026, de 25 de marzo, y la Ley 9/2025, de 3 de diciembre, de Movilidad Sostenible.';
        const legalLine3 = 'Formato digital segun Resolucion de 5 de junio de 2026 de la D.G. de Transporte por Carretera y Ferrocarril (BOE-A-2026-12784).';
        doc.text(legalLine1, pw / 2, footerY + 3, { align: 'center' });
        doc.text(legalLine2, pw / 2, footerY + 6, { align: 'center' });
        doc.text(legalLine3, pw / 2, footerY + 9, { align: 'center' });

        // Linea 2: referencia, pagina y fecha
        doc.setFontSize(6.5);
        doc.setTextColor(150, 150, 150);
        doc.text(`Ref: ${d.referencia} | Pag. ${p}/${totalPages}`, m, footerY + 14);
        doc.text(`Generado por DeCA Manager -- ${new Date().toLocaleString('es-ES')}`, pw - m, footerY + 14, { align: 'right' });
      }

      // ========== DESCARGAR (si no es solo para email) ==========
      if (!d._soloEmail) {
        doc.save(`${d.referencia || 'DeCA'}.pdf`);
        showToast('PDF generado correctamente');
      }

      return doc;

    } catch (err) {
      console.error('Error generando PDF:', err);
      showToast('Error generando PDF', 'error');
      return null;
    }
  },

  // ====== ENVIAR DECA POR EMAIL ======
  async _enviarPorEmail(d) {
    try {
      // Esperar a que jsPDF esté disponible (hasta 10 seg, útil con conexión lenta)
      if (typeof window.jspdf === 'undefined') {
        for (let i = 0; i < 10; i++) {
          await new Promise(r => setTimeout(r, 1000));
          if (typeof window.jspdf !== 'undefined') break;
        }
        if (typeof window.jspdf === 'undefined') {
          console.warn('jsPDF no se cargó tras 10s, email no enviado');
          showToast('No se pudo enviar email: librería PDF no cargada', 'warning');
          return;
        }
      }

      const docData = { ...d, _soloEmail: true };
      const doc = await this._generarPDFConDatos(docData);
      if (!doc) return;

      // Convertir a base64
      const pdfBase64 = doc.output('datauristring').split(',')[1];

      const fecha = d.fecha_transporte
        ? new Date(d.fecha_transporte).toLocaleDateString('es-ES')
        : '';

      const res = await fetch(SUPABASE_URL + '/functions/v1/send-deca-email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + sbToken(),
          'apikey': SUPABASE_ANON_KEY
        },
        body: JSON.stringify({
          pdfBase64,
          referencia: d.referencia,
          origen: d.origen,
          destino: d.destino,
          fecha,
          matricula: d.matricula_vehiculo
        })
      });

      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Error enviando email');

      showToast('📧 DeCA enviada por email');
    } catch (err) {
      console.error('Error enviando email:', err);
      showToast('DeCA creada, pero falló el envío por email', 'warning');
    }
  },

  // ====== EXPORTAR A EXCEL ======
  async showExportModal() {
    // Cargar listas para los selects
    const [conductoresRes, adminsRes, vehiculosRes, clientesRes] = await Promise.all([
      sbSelect('profiles', 'select=id,nombre,apellidos&activo=eq.true&rol=eq.conductor&order=nombre.asc'),
      sbSelect('profiles', 'select=id,nombre,apellidos&activo=eq.true&rol=eq.admin&order=nombre.asc'),
      sbSelect('vehiculos', 'select=id,matricula&activo=eq.true&order=matricula.asc'),
      sbSelect('clientes', 'select=id,nombre&activo=eq.true&order=nombre.asc')
    ]);

    const conductores = [...(conductoresRes.data || []), ...(adminsRes.data || [])];
    const vehiculos = vehiculosRes.data || [];
    const clientes = clientesRes.data || [];

    const hoy = new Date();
    const primerDiaMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1).toISOString().split('T')[0];
    const hoyStr = hoy.toISOString().split('T')[0];

    showModal('Exportar DeCA a Excel', `
      <form id="export-form" style="display:flex; flex-direction:column; gap:12px;">
        <p style="font-size:13px; color:var(--fg-secondary); margin:0;">Selecciona los filtros para la exportación</p>

        <div class="form-row">
          <div class="form-group">
            <label for="export-desde">Desde</label>
            <input type="date" id="export-desde" value="${primerDiaMes}">
          </div>
          <div class="form-group">
            <label for="export-hasta">Hasta</label>
            <input type="date" id="export-hasta" value="${hoyStr}">
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="export-estado">Estado</label>
            <select id="export-estado">
              <option value="">Todos</option>
              <option value="activo">Activa</option>
              <option value="modificado">Modificada</option>
              <option value="finalizado">Finalizada</option>
              <option value="anulado">Anulada</option>
            </select>
          </div>
          <div class="form-group">
            <label for="export-conductor">Conductor</label>
            <select id="export-conductor">
              <option value="">Todos</option>
              ${conductores.map(c => `<option value="${c.id}">${esc(c.nombre)} ${esc(c.apellidos)}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="export-vehiculo">Vehículo</label>
            <select id="export-vehiculo">
              <option value="">Todos</option>
              ${vehiculos.map(v => `<option value="${v.id}">${esc(v.matricula)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label for="export-cliente">Cliente (cargador)</label>
            <select id="export-cliente">
              <option value="">Todos</option>
              ${clientes.map(c => `<option value="${c.id}">${esc(c.nombre)}</option>`).join('')}
            </select>
          </div>
        </div>

        <div id="export-preview" style="font-size:13px; color:var(--fg-muted); text-align:center; padding:8px; background:var(--bg); border-radius:8px;">
          Calculando...
        </div>
      </form>
    `, `
      <button class="btn btn-secondary" onclick="closeModal()">Cancelar</button>
      <button class="btn btn-primary" id="export-btn" style="background:#16a34a; border-color:#16a34a;">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:middle; margin-right:4px;"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
        <span class="btn-text">Exportar</span>
        <span class="btn-spinner" hidden></span>
      </button>
    `);

    // Preview counter
    const updatePreview = () => {
      const filters = this._getExportFilters();
      const filtered = this._filterDecasForExport(filters);
      const el = document.getElementById('export-preview');
      if (el) el.textContent = `${filtered.length} DeCA${filtered.length !== 1 ? 's' : ''} encontrada${filtered.length !== 1 ? 's' : ''}`;
    };

    ['export-desde', 'export-hasta', 'export-estado', 'export-conductor', 'export-vehiculo', 'export-cliente'].forEach(id => {
      document.getElementById(id)?.addEventListener('change', updatePreview);
    });

    updatePreview();

    document.getElementById('export-btn')?.addEventListener('click', () => this.ejecutarExport());
  },

  _getExportFilters() {
    return {
      desde: document.getElementById('export-desde')?.value || '',
      hasta: document.getElementById('export-hasta')?.value || '',
      estado: document.getElementById('export-estado')?.value || '',
      conductorId: document.getElementById('export-conductor')?.value || '',
      vehiculoId: document.getElementById('export-vehiculo')?.value || '',
      clienteId: document.getElementById('export-cliente')?.value || '',
    };
  },

  _filterDecasForExport(filters) {
    let items = this.list;
    if (filters.desde) items = items.filter(d => d.fecha_transporte && d.fecha_transporte >= filters.desde);
    if (filters.hasta) items = items.filter(d => d.fecha_transporte && d.fecha_transporte <= filters.hasta);
    if (filters.estado) items = items.filter(d => d.estado === filters.estado);
    if (filters.conductorId) items = items.filter(d => d.conductor_id === filters.conductorId);
    if (filters.vehiculoId) items = items.filter(d => d.vehiculo_id === filters.vehiculoId);
    if (filters.clienteId) items = items.filter(d => d.cargador_id === filters.clienteId);
    return items;
  },

  async ejecutarExport() {
    const btn = document.getElementById('export-btn');
    btn.disabled = true;
    btn.querySelector('.btn-text').textContent = 'Generando...';
    btn.querySelector('.btn-spinner').hidden = false;

    try {
      const filters = this._getExportFilters();
      const items = this._filterDecasForExport(filters);

      if (items.length === 0) {
        showToast('No hay DeCAs con esos filtros', 'warning');
        return;
      }

      // Cargar SheetJS si no está cargado
      if (typeof XLSX === 'undefined') {
        await new Promise((resolve, reject) => {
          const script = document.createElement('script');
          script.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
          script.onload = resolve;
          script.onerror = reject;
          document.head.appendChild(script);
        });
      }

      const estadoMap = { activo: 'Activa', modificado: 'Modificada', finalizado: 'Finalizada', anulado: 'Anulada' };

      const rows = items.map(d => ({
        'Referencia': d.referencia || '',
        'Fecha': d.fecha_transporte || '',
        'Hora carga': d.hora_carga || '',
        'Estado': estadoMap[d.estado] || d.estado || '',
        'Origen': d.origen || '',
        'Destino': d.destino || '',
        'Mercancía': d.descripcion_mercancia || '',
        'Cantidad': d.cantidad || '',
        'Unidad': d.unidad || '',
        'Cargador': d.nombre_cargador || '',
        'NIF Cargador': d.nif_cargador || '',
        'Destinatario': d.nombre_destinatario || '',
        'NIF Destinatario': d.nif_destinatario || '',
        'Conductor': d.nombre_conductor || '',
        'DNI Conductor': d.dni_conductor || '',
        'Vehículo': d.matricula_vehiculo || '',
        'Remolque': d.matricula_remolque || '',
        'N. Autorización': d.num_autorizacion || '',
        'Versión': d.version || 1,
        'Creada': d.created_at ? new Date(d.created_at).toLocaleString('es-ES') : '',
      }));

      const ws = XLSX.utils.json_to_sheet(rows);

      ws['!cols'] = [
        { wch: 14 }, { wch: 12 }, { wch: 10 }, { wch: 12 },
        { wch: 20 }, { wch: 20 }, { wch: 22 }, { wch: 10 },
        { wch: 8 },  { wch: 22 }, { wch: 12 }, { wch: 22 },
        { wch: 12 }, { wch: 20 }, { wch: 12 }, { wch: 12 },
        { wch: 12 }, { wch: 14 }, { wch: 8 },  { wch: 18 },
      ];

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'DeCAs');

      const desde = filters.desde || 'inicio';
      const hasta = filters.hasta || 'hoy';
      XLSX.writeFile(wb, `DeCAs_${desde}_${hasta}.xlsx`);

      closeModal();
      showToast(`${items.length} DeCA${items.length !== 1 ? 's' : ''} exportada${items.length !== 1 ? 's' : ''}`);

    } catch (err) {
      console.error('Error exportando:', err);
      showToast('Error generando el Excel', 'error');
    } finally {
      btn.disabled = false;
      btn.querySelector('.btn-text').textContent = 'Exportar';
      btn.querySelector('.btn-spinner').hidden = true;
    }
  },

  // ====== TIMELINE / HISTORIAL ======
  async showTimeline(decaId) {
    closeModal();
    const deca = this.list.find(x => x.id === decaId);
    const ref = deca ? deca.referencia : decaId.slice(0, 8);

    // Cargar historial
    const { data, error } = await sbSelect('deca_historial', `select=*&deca_id=eq.${decaId}&order=created_at.desc`);
    if (error) {
      showToast('Error cargando historial', 'error');
      return;
    }

    const eventos = data || [];

    // Cargar nombres de usuarios
    const userIds = [...new Set(eventos.map(e => e.modificado_por).filter(Boolean))];
    let perfiles = {};
    if (userIds.length > 0) {
      const { data: pData } = await sbSelect('profiles', `select=id,nombre,apellidos&id=in.(${userIds.join(',')})`);
      if (pData) {
        for (const p of pData) {
          perfiles[p.id] = `${p.nombre || ''} ${p.apellidos || ''}`.trim() || 'Usuario';
        }
      }
    }

    // Labels legibles para campos
    const campoLabels = {
      creacion: null, finalizacion: null, anulacion: null,
      fecha_transporte: 'Fecha transporte', hora_carga: 'Hora de carga',
      origen: 'Origen', destino: 'Destino',
      descripcion_mercancia: 'Mercancía', cantidad: 'Cantidad', unidad: 'Unidad',
      nombre_cargador: 'Cargador', nif_cargador: 'NIF cargador',
      direccion_cargador: 'Dir. cargador',
      nombre_destinatario: 'Destinatario', nif_destinatario: 'NIF destinatario',
      direccion_destinatario: 'Dir. destinatario',
      matricula_vehiculo: 'Matrícula', matricula_remolque: 'Remolque',
      nombre_conductor: 'Conductor', dni_conductor: 'DNI conductor',
      num_autorizacion: 'Nº autorización',
    };

    // Agrupar por timestamp (misma edición = mismos segundo)
    const grupos = [];
    let currentGroup = null;
    for (const e of eventos) {
      const ts = e.created_at;
      // Agrupar si mismo segundo y misma versión
      if (currentGroup && currentGroup.version === e.version &&
          Math.abs(new Date(currentGroup.ts).getTime() - new Date(ts).getTime()) < 2000) {
        currentGroup.items.push(e);
      } else {
        currentGroup = { ts, version: e.version, user: e.modificado_por, items: [e] };
        grupos.push(currentGroup);
      }
    }

    // Renderizar timeline
    let timelineHTML = '';
    if (grupos.length === 0) {
      timelineHTML = '<p style="text-align:center; color:var(--fg-muted); padding:24px;">No hay registros de historial para esta DeCA.</p>';
    } else {
      timelineHTML = '<div style="position:relative; padding-left:24px;">';
      // Línea vertical
      timelineHTML += '<div style="position:absolute; left:8px; top:4px; bottom:4px; width:2px; background:var(--border); border-radius:1px;"></div>';

      for (const g of grupos) {
        const fecha = new Date(g.ts);
        const fechaStr = fecha.toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' });
        const horaStr = fecha.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
        const usuario = perfiles[g.user] || 'Sistema';
        const primerCampo = g.items[0].campo;

        // Determinar tipo de evento y color
        let icon, color, titulo;
        if (primerCampo === 'creacion') {
          icon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 5v14M5 12h14"/></svg>';
          color = 'var(--primary)';
          titulo = 'DeCA creada';
        } else if (primerCampo === 'finalizacion') {
          icon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M20 6L9 17l-5-5"/></svg>';
          color = 'var(--success)';
          titulo = 'DeCA finalizada';
        } else if (primerCampo === 'anulacion') {
          icon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M18 6L6 18M6 6l12 12"/></svg>';
          color = 'var(--danger)';
          titulo = 'DeCA anulada';
        } else {
          icon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>';
          color = 'var(--warning)';
          titulo = `Modificación (v${g.version})`;
        }

        timelineHTML += `
          <div style="position:relative; margin-bottom:20px;">
            <div style="position:absolute; left:-24px; top:2px; width:18px; height:18px; border-radius:50%; background:var(--bg-card); border:2px solid ${color}; display:flex; align-items:center; justify-content:center; color:${color};">
              ${icon}
            </div>
            <div style="background:var(--bg-card); border:1px solid var(--border); border-radius:10px; padding:12px; border-left:3px solid ${color};">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                <span style="font-weight:600; font-size:13px; color:var(--fg);">${titulo}</span>
                <span style="font-size:11px; color:var(--fg-muted);">${fechaStr} ${horaStr}</span>
              </div>
              <p style="font-size:12px; color:var(--fg-secondary); margin-bottom:${primerCampo === 'creacion' || primerCampo === 'finalizacion' ? '0' : '8px'};">
                por ${esc(usuario)}
              </p>`;

        // Detalles de cambios
        if (primerCampo === 'anulacion') {
          timelineHTML += `<p style="font-size:12px; color:var(--danger); margin-top:6px; font-style:italic;">Motivo: ${esc(g.items[0].valor_nuevo || '—')}</p>`;
        } else if (primerCampo !== 'creacion' && primerCampo !== 'finalizacion') {
          timelineHTML += '<div style="display:flex; flex-direction:column; gap:4px;">';
          for (const item of g.items) {
            // Ocultar campos _id (UUIDs internos sin valor para el usuario)
            if (item.campo.endsWith('_id')) continue;
            const label = campoLabels[item.campo] || item.campo;
            timelineHTML += `
              <div style="font-size:12px; padding:4px 8px; background:var(--bg); border-radius:6px;">
                <span style="color:var(--fg-muted); font-weight:500;">${esc(label)}:</span>
                <span style="color:var(--danger); text-decoration:line-through;">${esc(item.valor_anterior || '—')}</span>
                <span style="color:var(--fg-muted);">→</span>
                <span style="color:var(--success); font-weight:500;">${esc(item.valor_nuevo || '—')}</span>
              </div>`;
          }
          timelineHTML += '</div>';
        }

        timelineHTML += '</div></div>';
      }
      timelineHTML += '</div>';
    }

    showModal(`Historial — ${esc(ref)}`, `
      <div style="max-height:60vh; overflow-y:auto; padding:4px 0;">
        ${timelineHTML}
      </div>
    `, `
      <button class="btn btn-secondary" style="justify-content:center;" onclick="Decas.showDetail(Decas.list.find(x=>x.id==='${decaId}'))">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 12H5M12 5l-7 7 7 7"/></svg>
        Volver al detalle
      </button>
      <button class="btn btn-secondary" style="justify-content:center;" onclick="closeModal()">Cerrar</button>
    `);
  },
};
