import { api } from '../api/client.js';
import { closeModal, openConfirmModal, openModal } from '../components/modal.js';
import { renderEmptyState, renderPaginationBar, renderTableSkeleton } from '../components/table.js';
import { showToast } from '../components/toast.js';
import { debounce, escapeHtml, formatDate, renderBadge, setButtonLoading } from '../utils/dom.js';
import { showFieldErrors, validateRequired } from '../utils/validators.js';

export async function renderProjectsView(container, session) {
  const isAdmin = session.user.role === 'company_admin';
  const canCreate = isAdmin || session.tenant?.settings?.allowEmployeeProjectCreate !== false;

  const state = {
    page: 1,
    search: '',
    status: '',
    priority: '',
  };

  let teamMembers = [];
  if (isAdmin) {
    try {
      const usersRes = await api.get('/api/v1/users', { query: { limit: 50, page: 1 } });
      teamMembers = usersRes.data.items || [];
    } catch {
      teamMembers = [];
    }
  }

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2>Workspace Projects</h2>
        <p>Manage initiatives isolated strictly to ${escapeHtml(session.tenant?.name || 'your company')}.</p>
      </div>
      ${canCreate ? `<button id="add-project-btn" type="button" class="btn btn-primary">+ New Project</button>` : ''}
    </div>

    ${
      !canCreate
        ? `<div class="alert-banner alert-info">Project creation is restricted to Company Admins by your workspace settings. You can still update existing project statuses.</div>`
        : ''
    }

    <div class="card">
      <div class="toolbar">
        <div class="toolbar-filters">
          <div class="search-input-wrap">
            <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="11" cy="11" r="8"></circle>
              <path d="m21 21-4.3-4.3"></path>
            </svg>
            <input id="proj-search" type="search" class="form-input" placeholder="Search project title or notes..." aria-label="Search projects" />
          </div>
          <select id="proj-status-filter" class="form-select" aria-label="Filter by status">
            <option value="">All Stages</option>
            <option value="planning">Planning</option>
            <option value="in_progress">In Progress</option>
            <option value="review">Review</option>
            <option value="completed">Completed</option>
          </select>
          <select id="proj-priority-filter" class="form-select" aria-label="Filter by priority">
            <option value="">All Priorities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </div>
      </div>

      <div id="projects-table-region"></div>
    </div>
  `;

  const region = container.querySelector('#projects-table-region');

  async function loadProjects() {
    region.innerHTML = renderTableSkeleton(6, 5);
    try {
      const res = await api.get('/api/v1/projects', {
        query: {
          page: state.page,
          limit: 8,
          search: state.search,
          status: state.status,
          priority: state.priority,
        },
      });
      const { items, pagination } = res.data;

      if (!items.length) {
        region.innerHTML = renderEmptyState({
          title: 'No projects found',
          description: 'Create your first workspace project or adjust your search filters.',
          actionHtml: canCreate
            ? `<button type="button" class="btn btn-primary btn-sm" id="empty-create-project">+ Create Project</button>`
            : '',
        });
        region.querySelector('#empty-create-project')?.addEventListener('click', () => openProjectModal());
        return;
      }

      region.innerHTML = `
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Project</th>
                <th>Owner</th>
                <th>Stage</th>
                <th>Priority</th>
                <th>Due Date</th>
                <th style="text-align: right;">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${items
                .map(
                  (p) => `
                <tr>
                  <td>
                    <div class="cell-primary">${escapeHtml(p.title)}</div>
                    <div class="cell-secondary">${escapeHtml(p.description || 'No description')}</div>
                  </td>
                  <td>${escapeHtml(p.ownerName)}</td>
                  <td>${renderBadge(p.status, p.status)}</td>
                  <td>${renderBadge(p.priority, p.priority)}</td>
                  <td>${formatDate(p.dueDate)}</td>
                  <td>
                    <div class="table-actions">
                      <button type="button" class="btn btn-secondary btn-sm" data-action="edit" data-id="${p.id}">Edit</button>
                      ${
                        isAdmin
                          ? `<button type="button" class="btn btn-danger btn-sm" data-action="delete" data-id="${p.id}">Delete</button>`
                          : ''
                      }
                    </div>
                  </td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
      `;

      region.appendChild(
        renderPaginationBar(pagination, (nextPage) => {
          state.page = nextPage;
          loadProjects();
        })
      );

      region.querySelectorAll('[data-action="edit"]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const project = items.find((item) => item.id === btn.dataset.id);
          if (project) openProjectModal(project);
        });
      });

      region.querySelectorAll('[data-action="delete"]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const project = items.find((item) => item.id === btn.dataset.id);
          if (!project) return;
          openConfirmModal({
            title: 'Delete Project',
            message: `Delete project "${project.title}"? This action cannot be undone.`,
            confirmLabel: 'Delete Project',
            onConfirm: async () => {
              await api.del(`/api/v1/projects/${project.id}`);
              showToast(`Deleted "${project.title}".`, 'success');
              await loadProjects();
            },
          });
        });
      });
    } catch (err) {
      region.innerHTML = `<div class="alert-banner alert-danger">${escapeHtml(err.message)}</div>`;
    }
  }

  function openProjectModal(existingProject = null) {
    const isEdit = Boolean(existingProject);
    const dueValue = existingProject?.dueDate
      ? new Date(existingProject.dueDate).toISOString().slice(0, 10)
      : '';

    openModal({
      title: isEdit ? 'Edit Project' : 'New Workspace Project',
      bodyHtml: `
        <form id="project-modal-form" novalidate>
          <div id="project-modal-alert" class="alert-banner alert-danger" hidden></div>
          <div class="form-group">
            <label class="form-label" for="p-title">Project Title</label>
            <input id="p-title" name="title" class="form-input" value="${escapeHtml(existingProject?.title || '')}" placeholder="Zero-Downtime Migration" required />
            <span class="form-error" data-error-for="title"></span>
          </div>
          <div class="form-group">
            <label class="form-label" for="p-desc">Description</label>
            <textarea id="p-desc" name="description" rows="3" class="form-textarea" placeholder="Key scope, milestones, and deliverables...">${escapeHtml(existingProject?.description || '')}</textarea>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="p-status">Stage</label>
              <select id="p-status" name="status" class="form-select">
                <option value="planning" ${existingProject?.status === 'planning' ? 'selected' : ''}>Planning</option>
                <option value="in_progress" ${existingProject?.status === 'in_progress' ? 'selected' : ''}>In Progress</option>
                <option value="review" ${existingProject?.status === 'review' ? 'selected' : ''}>Review</option>
                <option value="completed" ${existingProject?.status === 'completed' ? 'selected' : ''}>Completed</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label" for="p-priority">Priority</label>
              <select id="p-priority" name="priority" class="form-select">
                <option value="low" ${existingProject?.priority === 'low' ? 'selected' : ''}>Low</option>
                <option value="medium" ${!existingProject || existingProject?.priority === 'medium' ? 'selected' : ''}>Medium</option>
                <option value="high" ${existingProject?.priority === 'high' ? 'selected' : ''}>High</option>
                <option value="critical" ${existingProject?.priority === 'critical' ? 'selected' : ''}>Critical</option>
              </select>
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="p-due">Due Date</label>
              <input id="p-due" name="dueDate" type="date" class="form-input" value="${dueValue}" />
            </div>
            ${
              isAdmin && teamMembers.length
                ? `<div class="form-group">
                    <label class="form-label" for="p-owner">Project Owner</label>
                    <select id="p-owner" name="ownerId" class="form-select">
                      ${teamMembers
                        .map(
                          (m) =>
                            `<option value="${m.id}" ${(existingProject?.ownerId || session.user.id) === m.id ? 'selected' : ''}>${escapeHtml(m.name)}</option>`
                        )
                        .join('')}
                    </select>
                  </div>`
                : '<div></div>'
            }
          </div>
        </form>
      `,
      footerButtons: [
        { label: 'Cancel', variant: 'btn-secondary', onClick: ({ close }) => close() },
        {
          label: isEdit ? 'Save Project' : 'Create Project',
          variant: 'btn-primary',
          onClick: async ({ button }) => {
            const form = document.getElementById('project-modal-form');
            const alertEl = document.getElementById('project-modal-alert');
            alertEl.hidden = true;

            const title = form.title.value.trim();
            if (showFieldErrors(form, { title: validateRequired(title, 'Project title', 2, 100) })) {
              return;
            }

            setButtonLoading(button, true);
            try {
              const payload = {
                title,
                description: form.description.value.trim(),
                status: form.status.value,
                priority: form.priority.value,
                dueDate: form.dueDate.value || null,
                ...(isAdmin && form.ownerId ? { ownerId: form.ownerId.value } : {}),
              };

              if (isEdit) {
                await api.patch(`/api/v1/projects/${existingProject.id}`, payload);
                showToast('Project updated.', 'success');
              } else {
                await api.post('/api/v1/projects', payload);
                showToast('Project created.', 'success');
              }
              closeModal();
              await loadProjects();
            } catch (err) {
              alertEl.textContent = err.message;
              alertEl.hidden = false;
            } finally {
              setButtonLoading(button, false);
            }
          },
        },
      ],
    });
  }

  container.querySelector('#add-project-btn')?.addEventListener('click', () => openProjectModal());

  container.querySelector('#proj-search').addEventListener(
    'input',
    debounce((e) => {
      state.search = e.target.value.trim();
      state.page = 1;
      loadProjects();
    })
  );

  container.querySelector('#proj-status-filter').addEventListener('change', (e) => {
    state.status = e.target.value;
    state.page = 1;
    loadProjects();
  });

  container.querySelector('#proj-priority-filter').addEventListener('change', (e) => {
    state.priority = e.target.value;
    state.page = 1;
    loadProjects();
  });

  await loadProjects();
}
