import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import './app.css';

const entityTypes = [
  { id: 'student', label: 'Élèves', singular: 'élève', icon: 'users', tone: 'cyan' },
  { id: 'staff', label: 'Personnel & enseignants', singular: 'personnel ou enseignant', icon: 'briefcase', tone: 'violet' },
  { id: 'training', label: 'Participants aux formations', singular: 'participant', icon: 'book', tone: 'amber' }
];
const attendanceStatuses = [
  { id: 'present', label: 'Présent' },
  { id: 'late', label: 'En retard' },
  { id: 'absent', label: 'Absent' },
  { id: 'excused', label: 'Excusé' }
];
const navBase = [
  { id: 'dashboard', label: 'Tableau de bord', icon: 'grid' },
  { id: 'presences', label: 'Présences', icon: 'check' }
];
const navReports = [
  { id: 'rapports', label: 'Rapports', icon: 'chart' }
];
const groupLabel = (group) => entityTypes.find((type) => type.id === group.entityType)?.label || group.entityType;

function Icon({ name, size = 18 }) {
  const paths = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
    check: <><path d="M5 12.5 9.2 17 19 7"/><circle cx="12" cy="12" r="9"/></>,
    users: <><path d="M16 20v-1.7a4.3 4.3 0 0 0-4.3-4.3H7.3A4.3 4.3 0 0 0 3 18.3V20"/><circle cx="9.5" cy="7.5" r="3.5"/><path d="M16 3.7a3.5 3.5 0 0 1 0 6.8M21 20v-1.7a4.3 4.3 0 0 0-3-4.1"/></>,
    briefcase: <><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18M10 12v2h4v-2"/></>,
    book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 5.5v16M8 7h8M8 11h8"/></>,
    chart: <><path d="M4 19V5M4 19h17"/><path d="m7 15 3-4 3 2 5-7"/></>,
    search: <><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></>,
    plus: <><path d="M12 5v14M5 12h14"/></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6"/></>,
    download: <><path d="M12 3v12M7 10l5 5 5-5M4 20h16"/></>,
    chevron: <path d="m7 10 5 5 5-5"/>,
    sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></>,
    moon: <path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z"/>,
    settings: <><circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.7-1.4-2.4L7.3 15a7 7 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 2Z"/></>,
    logout: <><path d="M10 17l5-5-5-5M15 12H3"/><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/></>
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

function localDate() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function dateOffset(date, offset) {
  const result = new Date(`${date}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() + offset);
  return result.toISOString().slice(0, 10);
}

function weekStartDate(date) {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  return dateOffset(date, -((weekday + 6) % 7));
}

async function api(path, { token, ...options } = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers
    }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || `Erreur serveur (${response.status}).`);
  return data;
}

function workspacePath(path, workspaceId) {
  if (!workspaceId) return path;
  return `${path}${path.includes('?') ? '&' : '?'}workspaceId=${encodeURIComponent(workspaceId)}`;
}

function Status({ value }) {
  const option = attendanceStatuses.find((status) => status.id === value);
  if (!option) return <span className="status status-unmarked"><i />Non pointé</span>;
  return <span className={`status status-${value}`}><i />{option.label}</span>;
}

function Login({ onLogin, theme, onToggleTheme }) {
  const [email, setEmail] = useState('admin@presencehub.local');
  const [password, setPassword] = useState('admin123');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const result = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
      onLogin(result);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  return <main className="login-shell"><button className="logout-button theme-toggle login-theme-toggle" onClick={onToggleTheme} aria-label={theme === 'light' ? 'Activer le mode sombre' : 'Activer le mode clair'}><Icon name={theme === 'light' ? 'moon' : 'sun'} size={16} />{theme === 'light' ? 'Mode sombre' : 'Mode clair'}</button><form className="login-card" onSubmit={submit}>
    <div className="brand login-brand"><span className="brand-mark">PH</span><span>Presence<span>Hub</span></span></div>
    <p className="panel-kicker">ESPACE DE GESTION</p><h1>Connexion</h1>
    <p className="muted">Connectez-vous pour gérer les présences de votre établissement ou centre de formation.</p>
    {error && <p className="form-error" role="alert">{error}</p>}
    <label className="form-field">Adresse email<input type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
    <label className="form-field">Mot de passe<input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
    <button className="button primary login-submit" disabled={loading}>{loading ? 'Connexion…' : 'Se connecter'} <Icon name="arrow" size={16} /></button>
    <p className="demo-hint">Compte administrateur : utilisez les identifiants configurés par votre établissement.<br />Après le seed : user@presencehub.local / mot de passe DEMO_USER_PASSWORD.</p>
  </form></main>;
}

function PageHeader({ kicker, title, description, children }) {
  return <section className="welcome-row"><div><p className="eyebrow">{kicker}</p><h1>{title}</h1><p className="muted">{description}</p></div>{children}</section>;
}

function MetricCard({ label, value, tone, icon }) {
  return <div className="metric-card"><div className="metric-top"><span className={`metric-icon ${tone}`}><Icon name={icon} size={17} /></span></div><div className="metric-label">{label}</div><div className="metric-value-row"><strong>{value}</strong></div></div>;
}

function Dashboard({ token, onNavigate, workspaceId, workspace }) {
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState('');
  const [date, setDate] = useState(localDate());
  useEffect(() => {
    let active = true;
    api(workspacePath(`/api/dashboard?date=${date}`, workspaceId), { token }).then((nextSummary) => {
      if (active) { setSummary(nextSummary); setError(''); }
    }).catch((requestError) => { if (active) setError(requestError.message); });
    return () => { active = false; };
  }, [token, date, workspaceId]);

  return <>
    <PageHeader kicker={workspace ? (workspace.type === 'school' ? 'ESPACE ÉTABLISSEMENT' : 'ESPACE CENTRE DE FORMATION') : 'VUE GLOBALE ADMINISTRATEUR'} title={<>Bonjour, <span>voici votre journée.</span></>} description={workspace ? `Suivi des présences — ${workspace.name}.` : 'Vue consolidée des espaces établissement et centre de formation.'}>
      <label className="date-filter">Date <input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
    </PageHeader>
    {error && <p className="form-error" role="alert">{error}</p>}
    <section className="metrics-grid">
      <MetricCard label="Présents" value={summary?.present ?? '—'} tone="cyan" icon="check" />
      <MetricCard label="Absents" value={summary?.absent ?? '—'} tone="rose" icon="users" />
      <MetricCard label="En retard" value={summary?.late ?? '—'} tone="amber" icon="chart" />
      <MetricCard label="Taux de présence" value={summary ? `${summary.rate}%` : '—'} tone="violet" icon="grid" />
    </section>
    <section className="dashboard-grid">
      {entityTypes.filter((type) => !workspace || (workspace.type === 'school' ? type.id !== 'training' : type.id === 'training')).map((type) => <button className="panel category-card" key={type.id} onClick={() => onNavigate(type.id)}>
        <span className={`metric-icon ${type.tone}`}><Icon name={type.icon} size={18} /></span><span>{type.label}</span><strong>{summary?.byType?.[type.id] ?? '—'}</strong>
      </button>)}
      <button className="panel category-card" onClick={() => onNavigate('presences')}>
        <span className="metric-icon rose"><Icon name="check" size={18} /></span><span>Non pointés aujourd’hui</span><strong>{summary?.unmarked ?? '—'}</strong>
      </button>
    </section>
    <section className="dashboard-grid">
      <div className="panel trend-panel"><div className="panel-heading"><div><p className="panel-kicker">7 DERNIERS JOURS</p><h2>Tendance des présences</h2></div></div>
        <div className="week-chart">{(summary?.week || []).map((day) => {
          const total = day.present + day.late + day.absent + day.excused;
          const scale = Math.max(1, ...((summary?.week || []).map((item) => item.present + item.late + item.absent + item.excused)));
          return <div className="week-day" key={day.date}><span>{new Date(`${day.date}T00:00:00`).toLocaleDateString('fr-FR', { weekday: 'short' })}</span><div className="week-track"><i className="week-present" style={{ width: `${day.present / scale * 100}%` }} /><i className="week-late" style={{ width: `${day.late / scale * 100}%` }} /><i className="week-absent" style={{ width: `${day.absent / scale * 100}%` }} /></div><small>{total}</small></div>;
        })}</div>
        <div className="trend-legend"><span><i className="legend-dot cyan-bg" /> Présents</span><span><i className="legend-dot amber-bg" /> Retards</span><span><i className="legend-dot rose-bg" /> Absents</span></div>
      </div>
      <div className="panel distribution-panel"><div className="panel-heading"><div><p className="panel-kicker">RÉSUMÉ DU JOUR</p><h2>Pointages enregistrés</h2></div></div>
        <div className="distribution-list">{attendanceStatuses.map((status) => <div key={status.id}><span>{status.label}</span><strong>{summary?.[status.id] ?? '—'}</strong></div>)}</div>
        <div className="distribution-list"><div><span>Non pointés</span><strong>{summary?.unmarked ?? '—'}</strong></div><div><span>Total actifs</span><strong>{summary?.total ?? '—'}</strong></div></div>
      </div>
    </section>
    <section className="panel activity-panel"><div className="panel-heading"><div><p className="panel-kicker">ACTIVITÉ DU JOUR</p><h2>Derniers pointages</h2></div><button className="text-button" onClick={() => onNavigate('presences')}>Gérer les présences <Icon name="arrow" size={15} /></button></div>
      <div className="table-wrap"><table><thead><tr><th>PERSONNE</th><th>CATÉGORIE</th>{!workspace && <th>ESPACE</th>}<th>GROUPE / FONCTION</th><th>STATUT</th></tr></thead><tbody>
        {(summary?.recent || []).map((row) => <tr key={row.id}><td><strong>{row.firstName} {row.lastName}</strong></td><td>{entityTypes.find((type) => type.id === row.entityType)?.label}</td>{!workspace && <td>{row.workspaceName || '—'}</td>}<td>{row.groupName || '—'}</td><td><Status value={row.status} /></td></tr>)}
        {!summary?.recent?.length && <tr><td colSpan={!workspace ? 5 : 4} className="empty-row">Aucun pointage enregistré pour cette date.</td></tr>}
      </tbody></table></div>
    </section>
  </>;
}

function EntityManager({ type, token, user, notify, workspaceId, workspaces, workspace }) {
  const [rows, setRows] = useState([]);
  const [groups, setGroups] = useState([]);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [form, setForm] = useState(null);
  const [details, setDetails] = useState(null);
  const [badge, setBadge] = useState(null);
  const [saving, setSaving] = useState(false);
  const selectedType = entityTypes.find((item) => item.id === type);
  const showWorkspace = user.role === 'admin' && !workspaceId;
  const qrEnabled = !workspace || workspace.qrAttendanceEnabled !== false;

  async function refresh() {
    try {
      const [entities, availableGroups] = await Promise.all([
        api(workspacePath(`/api/entities?type=${type}`, workspaceId), { token }),
        api(user.role === 'admin' ? `/api/groups?type=${type}` : workspacePath(`/api/groups?type=${type}`, workspaceId), { token })
      ]);
      setRows(entities);
      setGroups(availableGroups);
      setError('');
    }
    catch (requestError) { setError(requestError.message); }
  }
  useEffect(() => { refresh(); }, [type, token, workspaceId]);
  useEffect(() => {
    setForm(null);
    setDetails(null);
  }, [workspaceId]);

  const filtered = useMemo(() => rows.filter((row) => `${row.firstName} ${row.lastName} ${row.groupName || ''} ${row.email || ''}`.toLowerCase().includes(query.toLowerCase())), [rows, query]);
  function updateField(event) { setForm({ ...form, [event.target.name]: event.target.value }); }

  async function submit(event) {
    event.preventDefault();
    if (!form?.id && !workspaceId) {
      setError('Choisissez un espace dans la barre latérale avant de créer une fiche.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const editing = Boolean(form.id);
      await api(workspacePath(editing ? `/api/entities/${form.id}` : '/api/entities', workspaceId), {
        token, method: editing ? 'PATCH' : 'POST',
        body: JSON.stringify({
          firstName: form.firstName,
          lastName: form.lastName,
          groupId: form.groupId ? Number(form.groupId) : null,
          email: form.email,
          entityType: type,
          workspaceId: Number(form.workspaceId || workspaceId)
        })
      });
      setForm(null);
      await refresh();
      notify(editing ? 'Entité modifiée.' : 'Entité ajoutée.');
    } catch (requestError) { setError(requestError.message); }
    finally { setSaving(false); }
  }

  async function remove(row) {
    if (!window.confirm(`Désactiver ${row.firstName} ${row.lastName} ?`)) return;
    try {
      await api(workspacePath(`/api/entities/${row.id}`, workspaceId), { token, method: 'DELETE' });
      await refresh();
      notify('Entité désactivée.');
    } catch (requestError) { setError(requestError.message); }
  }

  async function showDetails(row) {
    try { setDetails(await api(workspacePath(`/api/entities/${row.id}`, workspaceId), { token })); setError(''); }
    catch (requestError) { setError(requestError.message); }
  }

  async function showBadge(row) {
    try {
      const { badgeToken } = await api(workspacePath(`/api/entities/${row.id}/badge`, workspaceId), { token });
      const { default: QRCode } = await import('qrcode');
      const image = await QRCode.toDataURL(badgeToken, { width: 260, margin: 2, errorCorrectionLevel: 'M' });
      setBadge({ entity: row, image });
      setError('');
    } catch (requestError) { setError(requestError.message); }
  }

  async function rotateBadge() {
    if (!badge || user.role !== 'admin') return;
    if (!window.confirm(`Renouveler le badge QR de ${badge.entity.firstName} ${badge.entity.lastName} ? L’ancien badge sera invalidé.`)) return;
    try {
      const { badgeToken } = await api(workspacePath(`/api/entities/${badge.entity.id}/badge/rotate`, workspaceId), { token, method: 'POST' });
      const { default: QRCode } = await import('qrcode');
      const image = await QRCode.toDataURL(badgeToken, { width: 260, margin: 2, errorCorrectionLevel: 'M' });
      setBadge((current) => ({ ...current, image }));
      notify('Badge renouvelé. L’ancien QR code est maintenant invalide.');
    } catch (requestError) { setError(requestError.message); }
  }

  return <>
    <PageHeader kicker="ANNUAIRE" title={<>{selectedType.label} <span>.</span></>} description={`Consultez et gérez les fiches ${selectedType.singular}s.`}>
      {user.role === 'admin' && <button className="button primary" disabled={!workspaceId} title={!workspaceId ? 'Choisissez un espace avant de créer une fiche.' : ''} onClick={() => setForm({ firstName: '', lastName: '', groupName: '', email: '' })}><Icon name="plus" size={17} /> Ajouter</button>}
    </PageHeader>
    {error && <p className="form-error" role="alert">{error}</p>}
    {badge && <div className="badge-overlay" role="dialog" aria-modal="true" aria-label="Badge QR"><section className="panel badge-card"><button className="link-button badge-close" onClick={() => setBadge(null)}>Fermer</button><p className="panel-kicker">BADGE DE PRÉSENCE</p><h2>{badge.entity.firstName} {badge.entity.lastName}</h2><p className="muted">{badge.entity.group?.name || badge.entity.groupName || selectedType.label}</p><img src={badge.image} alt={`Badge QR de ${badge.entity.firstName} ${badge.entity.lastName}`} /><p className="muted">Présentez ce badge à l’agent lors d’une séance ouverte.</p><div className="form-actions"><button className="button secondary-button" onClick={() => window.print()}>Imprimer</button>{user.role === 'admin' && <button className="button secondary-button" onClick={rotateBadge}>Renouveler le QR</button>}</div></section></div>}
    {details && <section className="panel entity-details"><div className="panel-heading"><div><p className="panel-kicker">FICHE ENTITÉ</p><h2>{details.firstName} {details.lastName}</h2></div><button className="link-button" onClick={() => setDetails(null)}>Fermer</button></div><div className="detail-grid"><span>Catégorie<strong>{selectedType.label}</strong></span>{showWorkspace && <span>Espace<strong>{details.workspace?.name || 'Non renseigné'}</strong></span>}<span>Classe / groupe<strong>{details.group?.name || details.groupName || 'Non renseigné'}</strong></span><span>Email<strong>{details.email || 'Non renseigné'}</strong></span><span>État<strong>{details.active ? 'Actif' : 'Désactivé'}</strong></span></div></section>}
    {form && <form className="panel entity-form" onSubmit={submit}>
      <h2>{form.id ? 'Modifier une fiche' : 'Nouvelle fiche'}</h2>
      <label className="form-field">Prénom<input name="firstName" required value={form.firstName} onChange={updateField} /></label>
      <label className="form-field">Nom<input name="lastName" required value={form.lastName} onChange={updateField} /></label>
      {user.role === 'admin' && <label className="form-field">Espace<select name="workspaceId" disabled={!form.id} value={form.workspaceId || workspaceId || ''} onChange={(event) => setForm({ ...form, workspaceId: event.target.value, groupId: '' })}><option value="">Choisir un espace</option>{workspaces.filter((workspace) => workspace.active && (type === 'training' ? workspace.type === 'training_center' : workspace.type === 'school')).map((workspace) => <option value={workspace.id} key={workspace.id}>{workspace.name}</option>)}</select></label>}
      <label className="form-field">Classe / service / formation<select name="groupId" value={form.groupId || ''} onChange={updateField}><option value="">Aucun groupe</option>{groups.filter((group) => group.workspaceId === Number(form.workspaceId || workspaceId)).map((group) => <option value={group.id} key={group.id}>{group.name}{group.academicYear ? ` · ${group.academicYear}` : ''}</option>)}</select></label>
      <label className="form-field">Email<input name="email" type="email" value={form.email} onChange={updateField} /></label>
      <div className="form-actions"><button type="button" className="button secondary-button" onClick={() => setForm(null)}>Annuler</button><button className="button primary" disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button></div>
    </form>}
    <section className="panel activity-panel"><div className="panel-heading"><div><p className="panel-kicker">LISTE</p><h2>{rows.length} fiche(s)</h2></div><label className="search-box small"><Icon name="search" size={16} /><input placeholder="Rechercher..." value={query} onChange={(event) => setQuery(event.target.value)} /></label></div>
      <div className="table-wrap"><table><thead><tr><th>PERSONNE</th>{showWorkspace && <th>ESPACE</th>}<th>GROUPE / FONCTION</th><th>EMAIL</th>{qrEnabled && <th>BADGE QR</th>}{user.role === 'admin' && <th>ACTIONS</th>}</tr></thead><tbody>
        {filtered.map((row) => <tr key={row.id}><td><button className="link-button" onClick={() => showDetails(row)}>{row.firstName} {row.lastName}</button></td>{showWorkspace && <td>{row.workspace?.name || '—'}</td>}<td>{row.group?.name || row.groupName || '—'}</td><td>{row.email || '—'}</td>{qrEnabled && <td><button className="link-button" onClick={() => showBadge(row)}>Afficher / imprimer</button></td>}{user.role === 'admin' && <td className="row-actions"><button className="link-button" onClick={() => setForm({ ...row, groupId: row.groupId ? String(row.groupId) : '' })}>Modifier</button><button className="link-button danger-link" onClick={() => remove(row)}>Désactiver</button></td>}</tr>)}
        {!filtered.length && <tr><td colSpan={(user.role === 'admin' ? 5 : 4) + (showWorkspace ? 1 : 0) - (!qrEnabled ? 1 : 0)} className="empty-row">Aucune fiche trouvée.</td></tr>}
      </tbody></table></div>
    </section>
  </>;
}

function GroupManager({ token, notify, workspaceId, workspace }) {
  const [groups, setGroups] = useState([]);
  const [form, setForm] = useState(() => ({ name: '', entityType: workspace?.type === 'training_center' ? 'training' : 'student', academicYear: '', description: '' }));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function refresh() {
    try { setGroups(await api(workspacePath('/api/groups', workspaceId), { token })); setError(''); }
    catch (requestError) { setError(requestError.message); }
  }
  useEffect(() => { refresh(); }, [token, workspaceId]);
  useEffect(() => {
    if (!form?.id) {
      setForm((current) => ({ ...current, entityType: workspace?.type === 'training_center' ? 'training' : 'student' }));
    }
  }, [workspaceId, workspace?.type]);

  async function submit(event) {
    event.preventDefault();
    if (!form?.id && !workspaceId) {
      setError('Choisissez un espace dans la barre latérale avant de créer un groupe.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const editing = Boolean(form.id);
      const body = { name: form.name, academicYear: form.academicYear, description: form.description, workspaceId: workspaceId ? Number(workspaceId) : null };
      if (!editing) body.entityType = form.entityType;
      await api(workspacePath(editing ? `/api/groups/${form.id}` : '/api/groups', workspaceId), {
        token, method: editing ? 'PATCH' : 'POST', body: JSON.stringify(body)
      });
      setForm({ name: '', entityType: workspace?.type === 'training_center' ? 'training' : 'student', academicYear: '', description: '' });
      await refresh();
      notify(editing ? 'Groupe modifié.' : 'Classe ou groupe créé.');
    } catch (requestError) { setError(requestError.message); }
    finally { setSaving(false); }
  }

  async function deactivate(group) {
    if (!window.confirm(`Désactiver « ${group.name} » ?`)) return;
    try {
      await api(workspacePath(`/api/groups/${group.id}`, workspaceId), { token, method: 'DELETE' });
      await refresh();
      notify('Groupe désactivé.');
    } catch (requestError) { setError(requestError.message); }
  }

  return <>
    <PageHeader kicker="STRUCTURE DES ESPACES" title={<>Classes & <span>groupes.</span></>} description="Les groupes restent rattachés à leur établissement ou centre de formation." />
    {error && <p className="form-error" role="alert">{error}</p>}
    <form className="panel entity-form" onSubmit={submit}>
      <h2>{form?.id ? 'Modifier le groupe' : 'Créer une classe ou un groupe'}</h2>
      <label className="form-field">Nom<input required maxLength="120" value={form?.name || ''} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
      <label className="form-field">Catégorie<select disabled={Boolean(form?.id)} value={form?.entityType || (workspace?.type === 'training_center' ? 'training' : 'student')} onChange={(event) => setForm({ ...form, entityType: event.target.value })}>{entityTypes.filter((type) => !workspace || (workspace.type === 'school' ? type.id !== 'training' : type.id === 'training')).map((type) => <option value={type.id} key={type.id}>{type.label}</option>)}</select></label>
      <label className="form-field">Année scolaire (facultatif)<input maxLength="20" placeholder="2026-2027" value={form?.academicYear || ''} onChange={(event) => setForm({ ...form, academicYear: event.target.value })} /></label>
      <label className="form-field">Description (facultatif)<input maxLength="255" value={form?.description || ''} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
      <div className="form-actions">{form?.id && <button type="button" className="button secondary-button" onClick={() => setForm({ name: '', entityType: workspace?.type === 'training_center' ? 'training' : 'student', academicYear: '', description: '' })}>Annuler</button>}<button className="button primary" disabled={saving || (!form?.id && !workspaceId)}>{saving ? 'Enregistrement…' : form?.id ? 'Enregistrer' : 'Créer'}</button></div>
    </form>
    <section className="panel activity-panel"><div className="panel-heading"><div><p className="panel-kicker">STRUCTURE ACTIVE</p><h2>{groups.length} classe(s) / groupe(s)</h2></div></div>
      <div className="table-wrap"><table><thead><tr><th>NOM</th>{!workspace && <th>ESPACE</th>}<th>CATÉGORIE</th><th>ANNÉE</th><th>PERSONNES</th><th>ACTIONS</th></tr></thead><tbody>
        {groups.map((group) => <tr key={group.id}><td><strong>{group.name}</strong>{group.description && <span className="secondary block">{group.description}</span>}</td>{!workspace && <td>{group.workspace?.name || '—'}</td>}<td>{groupLabel(group)}</td><td>{group.academicYear || '—'}</td><td>{group._count?.entities ?? 0}</td><td className="row-actions"><button className="link-button" onClick={() => setForm({ ...group })}>Modifier</button><button className="link-button danger-link" onClick={() => deactivate(group)}>Désactiver</button></td></tr>)}
        {!groups.length && <tr><td className="empty-row" colSpan={!workspace ? 6 : 5}>Aucune classe ou groupe défini.</td></tr>}
      </tbody></table></div>
    </section>
  </>;
}

function WorkspaceManager({ token, notify, onRefresh }) {
  const [workspaces, setWorkspaces] = useState([]);
  const [form, setForm] = useState({ name: '', type: 'school' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function refresh() {
    try { setWorkspaces(await api('/api/workspaces', { token })); setError(''); }
    catch (requestError) { setError(requestError.message); }
  }
  useEffect(() => { refresh(); }, [token]);

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const editing = Boolean(form.id);
      await api(editing ? `/api/workspaces/${form.id}` : '/api/workspaces', {
        token,
        method: editing ? 'PATCH' : 'POST',
        body: JSON.stringify(editing ? { name: form.name } : form)
      });
      setForm({ name: '', type: 'school' });
      await refresh();
      await onRefresh();
      notify(editing ? 'Espace modifié.' : 'Espace créé.');
    } catch (requestError) { setError(requestError.message); }
    finally { setSaving(false); }
  }

  async function toggleActive(workspace) {
    const active = !workspace.active;
    if (active && !window.confirm(`Réactiver « ${workspace.name} » ?`)) return;
    if (!active && !window.confirm(`Désactiver « ${workspace.name} » ?`)) return;
    try {
      await api(`/api/workspaces/${workspace.id}`, { token, method: 'PATCH', body: JSON.stringify({ active }) });
      await refresh();
      await onRefresh();
      notify(active ? 'Espace réactivé.' : 'Espace désactivé.');
    } catch (requestError) { setError(requestError.message); }
  }

  return <>
    <PageHeader kicker="ADMINISTRATION GLOBALE" title={<>Espaces de <span>gestion.</span></>} description="Séparez les données des établissements scolaires et des centres de formation." />
    {error && <p className="form-error" role="alert">{error}</p>}
    <form className="panel entity-form" onSubmit={submit}>
      <h2>{form.id ? 'Renommer un espace' : 'Créer un espace'}</h2>
      <label className="form-field">Nom de l’espace<input required maxLength="120" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
      <label className="form-field">Type d’espace<select disabled={Boolean(form.id)} value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })}><option value="school">Établissement scolaire</option><option value="training_center">Centre de formation</option></select></label>
      <div className="form-actions">{form.id && <button type="button" className="button secondary-button" onClick={() => setForm({ name: '', type: 'school' })}>Annuler</button>}<button className="button primary" disabled={saving}>{saving ? 'Enregistrement…' : form.id ? 'Enregistrer' : 'Créer'}</button></div>
    </form>
    <section className="panel activity-panel"><div className="panel-heading"><div><p className="panel-kicker">ESPACES PERSISTÉS</p><h2>{workspaces.length} espace(s)</h2></div></div><div className="table-wrap"><table><thead><tr><th>ESPACE</th><th>TYPE</th><th>COMPTES UTILISATEURS</th><th>PERSONNES</th><th>ÉTAT</th><th>ACTIONS</th></tr></thead><tbody>
      {workspaces.map((workspace) => <tr key={workspace.id}><td><strong>{workspace.name}</strong></td><td>{workspace.type === 'school' ? 'Établissement scolaire' : 'Centre de formation'}</td><td>{workspace._count?.users ?? 0}</td><td>{workspace._count?.entities ?? 0}</td><td>{workspace.active ? 'Actif' : 'Inactif'}</td><td className="row-actions"><button className="link-button" onClick={() => setForm({ ...workspace })}>Renommer</button><button className="link-button" onClick={() => toggleActive(workspace)}>{workspace.active ? 'Désactiver' : 'Réactiver'}</button></td></tr>)}
      {!workspaces.length && <tr><td className="empty-row" colSpan="6">Aucun espace défini.</td></tr>}
    </tbody></table></div></section>
  </>;
}

function WorkspaceSettings({ token, workspace, onRefresh, notify }) {
  const [settings, setSettings] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setSettings({
      sessionsEnabled: workspace?.sessionsEnabled !== false,
      qrAttendanceEnabled: workspace?.qrAttendanceEnabled !== false,
      automaticAbsencesEnabled: workspace?.automaticAbsencesEnabled !== false,
      reportsEnabled: workspace?.reportsEnabled !== false,
      justificationsEnabled: workspace?.justificationsEnabled !== false,
      attendanceAlertsEnabled: workspace?.attendanceAlertsEnabled !== false,
      recurringSessionsEnabled: workspace?.recurringSessionsEnabled !== false
    });
    setError('');
  }, [workspace]);

  function toggleFeature(feature, enabled) {
    setSettings((current) => ({
      ...current,
      [feature]: enabled,
      ...(feature === 'sessionsEnabled' && !enabled
        ? { qrAttendanceEnabled: false, automaticAbsencesEnabled: false, recurringSessionsEnabled: false }
        : {})
    }));
  }

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api(`/api/workspaces/${workspace.id}`, { token, method: 'PATCH', body: JSON.stringify(settings) });
      await onRefresh();
      notify('Fonctionnalités de l’espace mises à jour.');
    } catch (requestError) { setError(requestError.message); }
    finally { setSaving(false); }
  }

  if (!workspace) return <>
    <PageHeader kicker="PARAMÈTRES" title={<>Fonctionnalités <span>par espace.</span></>} description="Sélectionnez un espace dans la barre latérale pour configurer ses fonctionnalités." />
    <p className="muted">Les réglages ne modifient pas les autres espaces.</p>
  </>;

  const options = [
    { id: 'sessionsEnabled', title: 'Séances planifiées', description: 'Planifier, ouvrir et clôturer les séances de présence.' },
    { id: 'qrAttendanceEnabled', title: 'Pointage par badge QR', description: 'Afficher et imprimer les badges, puis scanner les entrées.', dependsOnSessions: true },
    { id: 'automaticAbsencesEnabled', title: 'Absences automatiques', description: 'À la clôture, marquer absents les membres sans pointage.', dependsOnSessions: true },
    { id: 'reportsEnabled', title: 'Rapports et exports', description: 'Consulter l’historique détaillé et exporter les rapports CSV.' },
    { id: 'justificationsEnabled', title: 'Justification des absences', description: 'Recevoir des motifs d’absence et permettre leur validation.' },
    { id: 'attendanceAlertsEnabled', title: 'Alertes de présence', description: 'Créer des notifications internes lorsqu’une absence ou un retard est enregistré.' },
    { id: 'recurringSessionsEnabled', title: 'Planification récurrente', description: 'Générer des séances à partir de jours de semaine sélectionnés.', dependsOnSessions: true }
  ];

  return <>
    <PageHeader kicker="PARAMÈTRES DE L’ESPACE" title={<>Fonctionnalités <span>activables.</span></>} description={`Choisissez les outils disponibles pour « ${workspace.name} ». Ces réglages ne touchent pas aux autres espaces.`} />
    {error && <p className="form-error" role="alert">{error}</p>}
    <form className="panel settings-panel" onSubmit={save}>
      <div className="panel-heading"><div><p className="panel-kicker">OPTIONS FACULTATIVES</p><h2>Modules de gestion</h2></div></div>
      <p className="muted">Le répertoire, les comptes et le pointage manuel restent disponibles pour garantir la gestion de base.</p>
      <div className="feature-options">{options.map((option) => <label className="feature-option" key={option.id}>
        <span><strong>{option.title}</strong><small>{option.description}</small></span>
        <input type="checkbox" checked={Boolean(settings?.[option.id])} disabled={option.dependsOnSessions && !settings?.sessionsEnabled} onChange={(event) => toggleFeature(option.id, event.target.checked)} />
      </label>)}</div>
      {!settings?.sessionsEnabled && <p className="muted feature-hint">Le QR, les absences automatiques et la planification récurrente nécessitent les séances planifiées; ils sont désactivés avec elles.</p>}
      <div className="form-actions"><button className="button primary" disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer les paramètres'}</button></div>
    </form>
  </>;
}

function Attendance({ token, user, notify, workspaceId, workspace }) {
  const [date, setDate] = useState(localDate());
  const [calendarStart, setCalendarStart] = useState(() => weekStartDate(localDate()));
  const [type, setType] = useState('all');
  const [groupFilter, setGroupFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [rows, setRows] = useState([]);
  const [availableGroups, setAvailableGroups] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [justifications, setJustifications] = useState([]);
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [sessionForm, setSessionForm] = useState({ groupId: '', title: '', startTime: '08:00', lateGraceMinutes: '10' });
  const [scheduleForm, setScheduleForm] = useState({ groupId: '', title: '', startTime: '08:00', lateGraceMinutes: '10', weekdays: [1, 2, 3, 4, 5], from: localDate(), to: dateOffset(localDate(), 28) });
  const [error, setError] = useState('');
  const [scanMessage, setScanMessage] = useState('');
  const [scanFailed, setScanFailed] = useState(false);
  const [savingId, setSavingId] = useState(null);
  const [query, setQuery] = useState('');
  const [scanning, setScanning] = useState(false);
  const scanBusy = useRef(false);
  const sessionsEnabled = !workspace || workspace.sessionsEnabled !== false;
  const qrAttendanceEnabled = !workspace || workspace.qrAttendanceEnabled !== false;
  const automaticAbsencesEnabled = !workspace || workspace.automaticAbsencesEnabled !== false;
  const reportsEnabled = !workspace || workspace.reportsEnabled !== false;
  const justificationsEnabled = !workspace || workspace.justificationsEnabled !== false;
  const recurringSessionsEnabled = !workspace || workspace.recurringSessionsEnabled !== false;
  const attendanceAlertsEnabled = !workspace || workspace.attendanceAlertsEnabled !== false;
  const canMarkExcused = user.role === 'admin' || !justificationsEnabled;
  const calendarDates = Array.from({ length: 7 }, (_value, index) => dateOffset(calendarStart, index));

  async function refreshAttendance() {
    try {
      const result = await api(workspacePath(`/api/attendance?date=${date}`, workspaceId), { token });
      setRows(result.rows.map((row) => ({ ...row, draftStatus: row.status || '', draftNote: row.note || '', justificationReason: '' })));
      setError('');
    } catch (requestError) { setError(requestError.message); }
  }
  async function refreshSessions() {
    if (!sessionsEnabled) {
      setSessions([]);
      setAvailableGroups([]);
      setSelectedSessionId('');
      setScanning(false);
    } else {
      try {
        const [nextSessions, nextGroups] = await Promise.all([
          api(workspacePath(`/api/attendance/sessions?from=${calendarStart}&to=${dateOffset(calendarStart, 6)}`, workspaceId), { token }),
          api(workspacePath('/api/groups', workspaceId), { token })
        ]);
        setSessions(nextSessions);
        setAvailableGroups(nextGroups);
        setSelectedSessionId((current) => nextSessions.some((session) => String(session.id) === current && session.sessionDate === date)
          ? current
          : String(nextSessions.find((session) => session.sessionDate === date && session.status === 'open')?.id ||
            nextSessions.find((session) => session.sessionDate === date)?.id || ''));
        setError('');
      } catch (requestError) { setError(requestError.message); }
    }
  }
  async function refreshJustifications() {
    if (!justificationsEnabled) { setJustifications([]); return; }
    try {
      setJustifications(await api(workspacePath('/api/attendance/justifications', workspaceId), { token }));
    } catch (requestError) { setError(requestError.message); }
  }
  useEffect(() => { refreshAttendance(); refreshSessions(); refreshJustifications(); }, [date, calendarStart, token, workspaceId, sessionsEnabled, justificationsEnabled]);
  useEffect(() => { setType('all'); setGroupFilter('all'); setStatusFilter('all'); }, [workspaceId]);

  const selectedSession = sessions.find((session) => String(session.id) === selectedSessionId) || null;
  const categoryRows = type === 'all' ? rows : rows.filter((row) => row.entityType === type);
  const groups = useMemo(() => {
    const available = new Map();
    categoryRows.forEach((row) => {
      const name = row.group?.name || row.groupName;
      if (name) available.set(row.group?.id ? `id:${row.group.id}` : `legacy:${name}`, name);
    });
    return [...available.entries()].sort((a, b) => a[1].localeCompare(b[1], 'fr'));
  }, [categoryRows]);
  const visibleRows = rows.filter((row) =>
    `${row.firstName} ${row.lastName} ${row.groupName || ''}`.toLowerCase().includes(query.toLowerCase()) &&
    (type === 'all' || row.entityType === type) &&
    (groupFilter === 'all' || (groupFilter.startsWith('id:') ? `id:${row.group?.id}` === groupFilter : (row.group?.name || row.groupName) === groupFilter.slice(7))) &&
    (statusFilter === 'all' || (statusFilter === 'unmarked' ? !row.status : row.status === statusFilter))
  );

  async function createSession(event) {
    event.preventDefault();
    try {
      const session = await api(workspacePath('/api/attendance/sessions', workspaceId), {
        token,
        method: 'POST',
        body: JSON.stringify({
          groupId: Number(sessionForm.groupId),
          date,
          title: sessionForm.title,
          startTime: sessionForm.startTime,
          lateGraceMinutes: Number(sessionForm.lateGraceMinutes)
        })
      });
      setSelectedSessionId(String(session.id));
      setCalendarStart(weekStartDate(date));
      setScanMessage('');
      await refreshSessions();
      notify(`Séance planifiée pour ${session.group.name}.`);
    } catch (requestError) { setError(requestError.message); }
  }

  async function createRecurringSessions(event) {
    event.preventDefault();
    try {
      const result = await api(workspacePath('/api/attendance/schedules', workspaceId), {
        token,
        method: 'POST',
        body: JSON.stringify({
          groupId: Number(scheduleForm.groupId),
          title: scheduleForm.title,
          startTime: scheduleForm.startTime,
          lateGraceMinutes: Number(scheduleForm.lateGraceMinutes),
          weekdays: scheduleForm.weekdays,
          from: scheduleForm.from,
          to: scheduleForm.to
        })
      });
      setCalendarStart(weekStartDate(scheduleForm.from));
      setDate(scheduleForm.from);
      setSelectedSessionId('');
      await refreshSessions();
      notify(`${result.createdSessions} séance(s) créée(s)${result.skippedSessions ? `, ${result.skippedSessions} date(s) déjà planifiée(s)` : ''}.`);
    } catch (requestError) { setError(requestError.message); }
  }

  function toggleScheduleWeekday(day) {
    setScheduleForm((current) => ({
      ...current,
      weekdays: current.weekdays.includes(day)
        ? current.weekdays.filter((item) => item !== day)
        : [...current.weekdays, day].sort((a, b) => a - b)
    }));
  }

  async function submitJustification(row) {
    try {
      await api(workspacePath(`/api/attendance/${row.attendanceId}/justifications`, workspaceId), {
        token,
        method: 'POST',
        body: JSON.stringify({ reason: row.justificationReason })
      });
      await Promise.all([refreshAttendance(), refreshJustifications()]);
      notify('Demande de justification envoyée.');
    } catch (requestError) { setError(requestError.message); }
  }

  async function reviewJustification(justification, status) {
    const message = status === 'approved' ? 'Approuver la justification et marquer cette absence comme excusée ?' : 'Rejeter cette justification ?';
    if (!window.confirm(message)) return;
    try {
      await api(workspacePath(`/api/attendance/justifications/${justification.id}`, workspaceId), {
        token,
        method: 'PATCH',
        body: JSON.stringify({ status })
      });
      await Promise.all([refreshAttendance(), refreshJustifications()]);
      notify(status === 'approved' ? 'Absence marquée comme excusée.' : 'Justification rejetée.');
    } catch (requestError) { setError(requestError.message); }
  }

  async function changeSessionStatus(session, action) {
    if (action === 'close' && !window.confirm(automaticAbsencesEnabled
      ? 'Clôturer cette séance et marquer automatiquement les non-pointés comme absents ?'
      : 'Clôturer cette séance ?')) return;
    setDate(session.sessionDate);
    setCalendarStart(weekStartDate(session.sessionDate));
    try {
      const result = await api(workspacePath(`/api/attendance/sessions/${session.id}/${action}`, workspaceId), { token, method: 'POST' });
      setSelectedSessionId(String(session.id));
      setScanning(false);
      setScanMessage('');
      await Promise.all([refreshSessions(), refreshAttendance()]);
      notify(action === 'open'
        ? 'Séance ouverte. Le pointage QR et le pointage manuel sont actifs.'
        : `Séance clôturée : ${result.automaticAbsences} absence(s) ajoutée(s) automatiquement.`);
    } catch (requestError) { setError(requestError.message); }
  }

  useEffect(() => {
    if (!scanning || !sessionsEnabled || !qrAttendanceEnabled || selectedSession?.status !== 'open') return undefined;
    let disposed = false;
    let scanner;
    const startScanner = async () => {
      try {
        const { Html5Qrcode } = await import('html5-qrcode');
        if (disposed) return;
        scanner = new Html5Qrcode('attendance-qr-reader');
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 230, height: 230 } },
          async (badgeToken) => {
            if (scanBusy.current) return;
            scanBusy.current = true;
            try {
              const result = await api(workspacePath('/api/attendance/scan', workspaceId), {
                token,
                method: 'POST',
                body: JSON.stringify({ sessionId: selectedSession.id, badgeToken })
              });
              const statusLabel = attendanceStatuses.find((item) => item.id === result.status)?.label || result.status;
              setScanMessage(`${result.entity.firstName} ${result.entity.lastName} — ${statusLabel}`);
              setScanFailed(false);
              await Promise.all([refreshAttendance(), refreshSessions()]);
              notify(`Pointage QR enregistré : ${result.entity.firstName} ${result.entity.lastName}.`);
            } catch (requestError) {
              setScanMessage(requestError.message);
              setScanFailed(true);
            } finally {
              window.setTimeout(() => { scanBusy.current = false; }, 1200);
            }
          },
          () => {}
        );
        if (disposed && scanner.isScanning) await scanner.stop();
      } catch (scannerError) {
        if (!disposed) {
          setScanMessage(`Caméra indisponible : ${scannerError.message || 'autorisez son utilisation ou utilisez le pointage manuel.'}`);
          setScanFailed(true);
        }
      }
    };
    startScanner();
    return () => {
      disposed = true;
      if (scanner?.isScanning) scanner.stop().then(() => scanner.clear()).catch((scannerError) => console.error('Arrêt du scanner QR impossible:', scannerError));
    };
  }, [scanning, sessionsEnabled, qrAttendanceEnabled, selectedSession?.id, selectedSession?.status, token, workspaceId]);

  async function save(row) {
    if (!row.draftStatus) { setError('Choisissez un statut avant d’enregistrer.'); return; }
    setSavingId(row.id);
    try {
      const matchingSession = selectedSession?.groupId === row.groupId ? selectedSession : null;
      await api(workspacePath('/api/attendance', workspaceId), {
        token,
        method: 'POST',
        body: JSON.stringify({
          entityId: row.id,
          date,
          status: row.draftStatus,
          note: row.draftNote,
          sessionId: matchingSession?.id || null
        })
      });
      await Promise.all([refreshAttendance(), refreshSessions()]);
      notify(`Présence enregistrée pour ${row.firstName} ${row.lastName}.`);
    } catch (requestError) { setError(requestError.message); }
    finally { setSavingId(null); }
  }

  function exportCsv() {
    const header = ['Prénom', 'Nom', 'Catégorie', 'Groupe / fonction', 'Date', 'Statut', 'Heure de pointage', 'Source', 'Note'];
    const lines = visibleRows.map((row) => [row.firstName, row.lastName, entityTypes.find((item) => item.id === row.entityType)?.label, row.groupName, date, attendanceStatuses.find((item) => item.id === row.status)?.label || 'Non pointé', row.checkInAt ? new Date(row.checkInAt).toLocaleTimeString('fr-FR') : '', row.source || '', row.note]);
    const csv = [header, ...lines].map((line) => line.map((value) => `"${String(value || '').replaceAll('"', '""')}"`).join(';')).join('\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
    link.download = `presences-${date}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  return <>
    <PageHeader kicker={workspace ? (workspace.type === 'school' ? 'PRÉSENCES DE L’ÉTABLISSEMENT' : 'PRÉSENCES DU CENTRE DE FORMATION') : 'PRÉSENCES — VUE GLOBALE'} title={<>Gestion des <span>présences.</span></>} description={sessionsEnabled ? 'Planifiez une séance et utilisez le QR ou le pointage manuel.' : 'Enregistrez et corrigez les présences manuellement.'}>
      {reportsEnabled && <button className="button secondary-button" onClick={exportCsv}><Icon name="download" size={16} /> Exporter CSV</button>}
    </PageHeader>
    {error && <p className="form-error" role="alert">{error}</p>}
    {sessionsEnabled && <section className="session-workflow">
      <form className="panel session-form" onSubmit={createSession}>
        <div><p className="panel-kicker">SÉANCES</p><h2>Planifier un pointage</h2><p className="muted">{automaticAbsencesEnabled ? 'À la clôture, les personnes non pointées sont marquées absentes.' : 'Les pointages existants sont conservés à la clôture.'}</p></div>
        <label className="form-field">Groupe / formation<select required value={sessionForm.groupId} onChange={(event) => setSessionForm({ ...sessionForm, groupId: event.target.value })}><option value="">Choisir un groupe</option>{availableGroups.map((group) => <option value={group.id} key={group.id}>{group.name}{group.workspace?.name && !workspaceId ? ` · ${group.workspace.name}` : ''}</option>)}</select></label>
        <label className="form-field">Date de la séance<input type="date" required value={date} onChange={(event) => { setDate(event.target.value); setCalendarStart(weekStartDate(event.target.value)); }} /></label>
        <label className="form-field">Heure de début<input type="time" required value={sessionForm.startTime} onChange={(event) => setSessionForm({ ...sessionForm, startTime: event.target.value })} /></label>
        <label className="form-field">Tolérance retard (minutes)<input type="number" min="0" max="180" required value={sessionForm.lateGraceMinutes} onChange={(event) => setSessionForm({ ...sessionForm, lateGraceMinutes: event.target.value })} /></label>
        <label className="form-field">Intitulé (facultatif)<input maxLength="120" value={sessionForm.title} onChange={(event) => setSessionForm({ ...sessionForm, title: event.target.value })} placeholder="Ex. Appel du matin" /></label>
        <button className="button primary" disabled={!availableGroups.length}><Icon name="plus" size={16} /> Planifier la séance</button>
      </form>
      {recurringSessionsEnabled && <form className="panel recurring-session-form" onSubmit={createRecurringSessions}>
        <div><p className="panel-kicker">PLANIFICATION RÉCURRENTE</p><h2>Créer plusieurs séances</h2><p className="muted">Les dates existantes restent inchangées; les doublons sont ignorés.</p></div>
        <label className="form-field">Groupe / formation<select required value={scheduleForm.groupId} onChange={(event) => setScheduleForm({ ...scheduleForm, groupId: event.target.value })}><option value="">Choisir un groupe</option>{availableGroups.map((group) => <option value={group.id} key={group.id}>{group.name}</option>)}</select></label>
        <label className="form-field">Intitulé<input maxLength="120" value={scheduleForm.title} onChange={(event) => setScheduleForm({ ...scheduleForm, title: event.target.value })} placeholder="Nom du cours ou de l’appel" /></label>
        <label className="form-field">Heure<input type="time" required value={scheduleForm.startTime} onChange={(event) => setScheduleForm({ ...scheduleForm, startTime: event.target.value })} /></label>
        <label className="form-field">Tolérance (minutes)<input type="number" min="0" max="180" required value={scheduleForm.lateGraceMinutes} onChange={(event) => setScheduleForm({ ...scheduleForm, lateGraceMinutes: event.target.value })} /></label>
        <label className="form-field">Du<input type="date" required value={scheduleForm.from} onChange={(event) => setScheduleForm({ ...scheduleForm, from: event.target.value })} /></label>
        <label className="form-field">Au<input type="date" required min={scheduleForm.from} value={scheduleForm.to} onChange={(event) => setScheduleForm({ ...scheduleForm, to: event.target.value })} /></label>
        <fieldset className="weekday-picker"><legend>Jours de répétition</legend>{['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'].map((label, day) => <label key={day}><input type="checkbox" checked={scheduleForm.weekdays.includes(day)} onChange={() => toggleScheduleWeekday(day)} />{label}</label>)}</fieldset>
        <button className="button primary" disabled={!scheduleForm.groupId || !scheduleForm.weekdays.length}><Icon name="plus" size={16} /> Générer les séances</button>
      </form>}
      <section className="panel session-list">
        <div className="panel-heading"><div><p className="panel-kicker">CALENDRIER DES SÉANCES</p><h2>{sessions.length} séance(s) · {calendarDates[0]} — {calendarDates[6]}</h2></div><div className="calendar-navigation"><button type="button" className="button secondary-button" onClick={() => setCalendarStart((current) => dateOffset(current, -7))}>‹ Semaine précédente</button><button type="button" className="button secondary-button" onClick={() => setCalendarStart((current) => dateOffset(current, 7))}>Semaine suivante ›</button></div></div>
        <div className="session-calendar">{calendarDates.map((day) => {
          const daySessions = sessions.filter((session) => session.sessionDate === day);
          return <section className={`calendar-day ${day === date ? 'calendar-day-active' : ''}`} key={day}>
            <button type="button" className="calendar-day-heading" onClick={() => { setDate(day); setSelectedSessionId(''); }}><strong>{new Date(`${day}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short' })}</strong><span>{new Date(`${day}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</span></button>
            {!daySessions.length && <small className="muted">Aucune séance</small>}
            {daySessions.map((session) => <article className={`session-item ${String(session.id) === selectedSessionId ? 'selected' : ''}`} key={session.id}>
              <button className="session-select" onClick={() => { setDate(session.sessionDate); setSelectedSessionId(String(session.id)); setScanMessage(''); }}><strong>{session.title}</strong><span>{session.group.name} · {session.startTime}</span><small>{session.counts?.present || 0} présent(s) · {session.counts?.late || 0} retard(s) · {session.counts?.absent || 0} absent(s)</small></button>
              <span className={`session-state session-${session.status}`}>{session.status === 'scheduled' ? 'Planifiée' : session.status === 'open' ? 'Ouverte' : 'Clôturée'}</span>
              {session.status === 'scheduled' && <button className="link-button" onClick={() => changeSessionStatus(session, 'open')}>Ouvrir</button>}
              {session.status === 'open' && <button className="link-button danger-link" onClick={() => changeSessionStatus(session, 'close')}>{automaticAbsencesEnabled ? 'Clôturer & absences' : 'Clôturer'}</button>}
            </article>)}
          </section>;
        })}</div>
      </section>
    </section>}
    {sessionsEnabled && selectedSession && <section className="panel scanner-panel">
      <div className="panel-heading"><div><p className="panel-kicker">POINTAGE SÉCURISÉ</p><h2>{selectedSession.title} · {selectedSession.group.name}</h2><p className="muted">Les retards sont calculés à partir de l’heure de début et du délai de tolérance configuré.</p></div>
        {qrAttendanceEnabled && selectedSession.status === 'open' && <button className="button primary" onClick={() => { setScanning((current) => !current); setScanMessage(''); setScanFailed(false); }}>{scanning ? 'Arrêter le scanner' : 'Scanner un badge QR'}</button>}
      </div>
      {selectedSession.status !== 'open' && <p className="muted">Ouvrez cette séance pour activer le pointage manuel associé{qrAttendanceEnabled ? ' et le scanner QR' : ''}.</p>}
      {!qrAttendanceEnabled && <p className="muted">Le pointage par badge QR est désactivé pour cet espace.</p>}
      {scanning && <div className="scanner-frame"><div id="attendance-qr-reader" /><p>Autorisez la caméra puis présentez le badge QR de la personne.</p></div>}
      {scanMessage && <p className={scanFailed ? 'form-error' : 'scan-success'} role="status">{scanMessage}</p>}
    </section>}
    {justificationsEnabled && <section className="panel activity-panel justification-panel">
      <div className="panel-heading"><div><p className="panel-kicker">SUIVI DES ABSENCES</p><h2>{justifications.length} demande(s) de justification</h2></div></div>
      {!justifications.length && <p className="muted">Aucune demande de justification pour cet espace.</p>}
      {justifications.map((item) => <article className="justification-item" key={item.id}>
        <div><strong>{item.attendance.entity.firstName} {item.attendance.entity.lastName}</strong><small>{item.attendance.entity.workspace?.name || workspace?.name || ''} · {item.attendance.attendanceDate?.slice?.(0, 10) || item.attendance.date}</small><p>{item.reason}</p>{item.reviewNote && <small>Commentaire de validation : {item.reviewNote}</small>}</div>
        <span className={`session-state justification-${item.status}`}>{item.status === 'pending' ? 'En attente' : item.status === 'approved' ? 'Approuvée' : 'Rejetée'}</span>
        {user?.role === 'admin' && item.status === 'pending' && <div className="row-actions"><button className="link-button" onClick={() => reviewJustification(item, 'approved')}>Approuver</button><button className="link-button danger-link" onClick={() => reviewJustification(item, 'rejected')}>Rejeter</button></div>}
      </article>)}
    </section>}
    <section className="attendance-category-picker" aria-label="Choisir la population à pointer">
      <button className={`panel category-choice ${type === 'all' ? 'selected' : ''}`} onClick={() => { setType('all'); setGroupFilter('all'); }}>
        <span className="metric-icon cyan"><Icon name="grid" size={18} /></span><span className="category-choice-copy"><strong>Toutes les catégories</strong><small>Vue complète de l’espace sélectionné</small></span><b>{rows.length}</b>
      </button>
      {entityTypes.filter((item) => !workspace || (workspace.type === 'school' ? item.id !== 'training' : item.id === 'training')).map((item) => {
        const count = rows.filter((row) => row.entityType === item.id).length;
        return <button key={item.id} className={`panel category-choice ${type === item.id ? 'selected' : ''}`} onClick={() => { setType(item.id); setGroupFilter('all'); }}>
          <span className={`metric-icon ${item.tone}`}><Icon name={item.icon} size={18} /></span><span className="category-choice-copy"><strong>{item.label}</strong><small>Choisir cette catégorie</small></span><b>{count}</b>
        </button>;
      })}
    </section>
    <section className="panel activity-panel"><div className="attendance-toolbar">
      <select className="filter-select" value={groupFilter} onChange={(event) => setGroupFilter(event.target.value)}><option value="all">Tous les groupes / formations</option>{groups.map(([groupKey, name]) => <option value={groupKey} key={groupKey}>{name}</option>)}</select>
      <select className="filter-select" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">Tous les statuts</option><option value="unmarked">Non pointés</option>{attendanceStatuses.map((status) => <option value={status.id} key={status.id}>{status.label}</option>)}</select>
      <label className="search-box small"><Icon name="search" size={16} /><input placeholder="Rechercher..." value={query} onChange={(event) => setQuery(event.target.value)} /></label>
    </div><div className="table-wrap"><table><thead><tr><th>PERSONNE</th><th>CATÉGORIE / GROUPE</th><th>STATUT</th><th>NOTE</th>{justificationsEnabled && <th>JUSTIFICATION</th>}<th>ACTION</th></tr></thead><tbody>
      {visibleRows.map((row) => <tr key={row.id}><td><strong>{row.firstName} {row.lastName}</strong></td><td>{entityTypes.find((item) => item.id === row.entityType)?.label}<span className="secondary block">{row.groupName || '—'}</span></td><td><select className="status-select" value={row.draftStatus} onChange={(event) => setRows((current) => current.map((item) => item.id === row.id ? { ...item, draftStatus: event.target.value } : item))}><option value="">Non pointé</option>{attendanceStatuses.filter((status) => canMarkExcused || status.id !== 'excused').map((status) => <option value={status.id} key={status.id}>{status.label}</option>)}</select></td><td><input className="note-input" placeholder={row.source === 'automatic' ? 'Absence automatique' : 'Facultatif'} value={row.draftNote} onChange={(event) => setRows((current) => current.map((item) => item.id === row.id ? { ...item, draftNote: event.target.value } : item))} /></td>{justificationsEnabled && <td>{row.status === 'absent' && !row.justification ? <div className="justification-submit"><input className="note-input" maxLength="500" placeholder="Motif de l’absence" value={row.justificationReason} onChange={(event) => setRows((current) => current.map((item) => item.id === row.id ? { ...item, justificationReason: event.target.value } : item))} /><button className="link-button" disabled={!row.justificationReason.trim()} onClick={() => submitJustification(row)}>Envoyer</button></div> : row.justification ? <span className={`session-state justification-${row.justification.status}`}>{row.justification.status === 'pending' ? 'En attente' : row.justification.status === 'approved' ? 'Approuvée' : 'Rejetée'}</span> : '—'}</td>}<td><button className="link-button" disabled={savingId === row.id} onClick={() => save(row)}>{savingId === row.id ? '…' : 'Enregistrer'}</button><span className="secondary block">{row.source === 'qr' ? 'QR' : row.source === 'automatic' ? 'Automatique' : row.source === 'manual' ? 'Manuel' : ''}{row.checkInAt ? ` · ${new Date(row.checkInAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : ''}</span></td></tr>)}
      {!visibleRows.length && <tr><td colSpan={justificationsEnabled ? 6 : 5} className="empty-row">Aucune entité active pour ces critères.</td></tr>}
    </tbody></table></div><div className="table-footer"><span>{visibleRows.length} entité(s) affichée(s)</span><span>{visibleRows.filter((row) => row.status).length} pointée(s)</span></div></section>
  </>;
}

function Notifications({ token, workspaceId, notify }) {
  const [notifications, setNotifications] = useState([]);
  const [error, setError] = useState('');
  async function refresh() {
    try {
      setNotifications(await api(workspacePath('/api/notifications', workspaceId), { token }));
      setError('');
    } catch (requestError) { setError(requestError.message); }
  }
  useEffect(() => { refresh(); }, [token, workspaceId]);
  async function markRead(notification) {
    try {
      await api(workspacePath(`/api/notifications/${notification.id}/read`, workspaceId), { token, method: 'PATCH' });
      await refresh();
      notify('Alerte marquée comme lue.');
    } catch (requestError) { setError(requestError.message); }
  }
  return <>
    <PageHeader kicker="SUIVI DES PRÉSENCES" title={<>Alertes de <span>présence.</span></>} description="Les utilisateurs autorisés de l’espace reçoivent ici les nouveaux retards et absences." />
    {error && <p className="form-error" role="alert">{error}</p>}
    <section className="panel notification-list">
      {!notifications.length && <p className="muted">Aucune alerte de présence.</p>}
      {notifications.map((item) => <article className={`notification-item ${item.readAt ? 'notification-read' : ''}`} key={item.id}>
        <span className="notification-dot" />
        <div><strong>{item.title}</strong><p>{item.message}</p><small>{item.workspace?.name || 'Espace'} · {new Date(item.createdAt).toLocaleString('fr-FR')}</small></div>
        {!item.readAt && <button className="link-button" onClick={() => markRead(item)}>Marquer comme lue</button>}
      </article>)}
    </section>
  </>;
}

function UserManager({ token, notify }) {
  const [users, setUsers] = useState([]);
  const [workspaces, setWorkspaces] = useState([]);
  const emptyForm = { name: '', email: '', password: '', role: 'user', workspaceId: '' };
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  async function refresh() {
    try {
      const [nextUsers, nextWorkspaces] = await Promise.all([api('/api/users', { token }), api('/api/workspaces', { token })]);
      setUsers(nextUsers);
      setWorkspaces(nextWorkspaces.filter((workspace) => workspace.active));
      setError('');
    }
    catch (requestError) { setError(requestError.message); }
  }
  useEffect(() => { refresh(); }, [token]);
  async function submit(event) {
    event.preventDefault();
    try {
      const editing = Boolean(form.id);
      const body = { name: form.name, email: form.email, role: form.role, workspaceId: form.role === 'user' ? Number(form.workspaceId) : null };
      if (form.password) body.password = form.password;
      await api(editing ? `/api/users/${form.id}` : '/api/users', {
        token, method: editing ? 'PATCH' : 'POST', body: JSON.stringify(editing ? body : { ...body, password: form.password })
      });
      setForm(emptyForm);
      await refresh();
      notify(editing ? 'Compte utilisateur modifié.' : 'Compte utilisateur créé.');
    } catch (requestError) { setError(requestError.message); }
  }
  async function remove(user) {
    if (!window.confirm(`Supprimer le compte ${user.name} (${user.email}) ?`)) return;
    try {
      await api(`/api/users/${user.id}`, { token, method: 'DELETE' });
      await refresh();
      notify('Compte utilisateur supprimé.');
    } catch (requestError) { setError(requestError.message); }
  }
  return <>
    <PageHeader kicker="ADMINISTRATION" title={<>Comptes <span>utilisateurs.</span></>} description="Créez des comptes et attribuez les rôles d’accès à PresenceHub." />
    {error && <p className="form-error" role="alert">{error}</p>}
    <form className="panel entity-form" onSubmit={submit}><h2>{form.id ? 'Modifier un compte' : 'Créer un compte'}</h2>
      <label className="form-field">Nom complet<input required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
      <label className="form-field">Email<input type="email" required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label>
      <label className="form-field">{form.id ? 'Nouveau mot de passe (facultatif)' : 'Mot de passe (8 caractères minimum)'}<input type="password" minLength="8" required={!form.id} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} /></label>
      <label className="form-field">Rôle<select value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value, workspaceId: event.target.value === 'admin' ? '' : form.workspaceId })}><option value="user">Utilisateur d’un espace</option><option value="admin">Administrateur global</option></select></label>
      {form.role === 'user' && <label className="form-field">Espace autorisé<select required value={form.workspaceId || ''} onChange={(event) => setForm({ ...form, workspaceId: event.target.value })}><option value="">Choisir un espace</option>{workspaces.map((workspace) => <option value={workspace.id} key={workspace.id}>{workspace.name}</option>)}</select></label>}
      <div className="form-actions">{form.id && <button type="button" className="button secondary-button" onClick={() => setForm(emptyForm)}>Annuler</button>}<button className="button primary">{form.id ? 'Enregistrer' : 'Créer le compte'}</button></div>
    </form>
    <section className="panel activity-panel"><div className="panel-heading"><div><p className="panel-kicker">COMPTES</p><h2>{users.length} utilisateur(s)</h2></div></div><div className="table-wrap"><table><thead><tr><th>NOM</th><th>EMAIL</th><th>RÔLE</th><th>ESPACE</th><th>ACTIONS</th></tr></thead><tbody>{users.map((user) => <tr key={user.id}><td><strong>{user.name}</strong></td><td>{user.email}</td><td>{user.role === 'admin' ? 'Administrateur global' : 'Utilisateur'}</td><td>{user.workspace?.name || 'Tous les espaces'}</td><td className="row-actions"><button className="link-button" onClick={() => setForm({ ...user, workspaceId: user.workspaceId || '', password: '' })}>Modifier</button><button className="link-button danger-link" onClick={() => remove(user)}>Supprimer</button></td></tr>)}</tbody></table></div></section>
  </>;
}

function Reports({ token, workspaceId, workspace }) {
  const [from, setFrom] = useState(() => dateOffset(localDate(), -6));
  const [to, setTo] = useState(localDate());
  const [type, setType] = useState('all');
  const [status, setStatus] = useState('all');
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const pageSize = 50;
  useEffect(() => {
    api(workspacePath(`/api/attendance/history?${new URLSearchParams({ from, to, type, status, page: String(page), limit: String(pageSize) })}`, workspaceId), { token })
      .then((data) => { setRows(data.rows); setTotal(data.total); setError(''); })
      .catch((requestError) => { setError(requestError.message); setRows([]); setTotal(0); });
  }, [from, to, type, status, page, token, workspaceId]);
  useEffect(() => { setType('all'); setPage(1); }, [workspaceId]);
  async function download() {
    try {
      const params = { from, to, type, status, page: '1', limit: '100' };
      const firstPage = await api(workspacePath(`/api/attendance/history?${new URLSearchParams(params)}`, workspaceId), { token });
      const allRows = [...firstPage.rows];
      for (let currentPage = 2; currentPage <= firstPage.pages; currentPage += 1) {
        const pageResult = await api(workspacePath(`/api/attendance/history?${new URLSearchParams({ ...params, page: String(currentPage) })}`, workspaceId), { token });
        allRows.push(...pageResult.rows);
      }
      const lines = [['Prénom', 'Nom', 'Espace', 'Type', 'Groupe / fonction', 'Séance', 'Date', 'Heure', 'Statut', 'Source', 'Note'], ...allRows.map((row) => [row.entity.firstName, row.entity.lastName, row.entity.workspace?.name || '', row.entity.entityType, row.entity.groupName || '', row.sessionTitle || '', row.date, row.checkInAt ? new Date(row.checkInAt).toLocaleTimeString('fr-FR') : '', row.status, row.source || 'manual', row.note])];
      const csv = lines.map((line) => line.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(';')).join('\n');
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
      link.download = `rapport-presences-${from}-${to}.csv`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch (requestError) {
      setError(requestError.message);
    }
  }
  const changeFilter = (setter) => (event) => { setter(event.target.value); setPage(1); };
  return <>
    <PageHeader kicker={workspace ? workspace.name : 'TOUS LES ESPACES'} title={<>Rapports de <span>présence.</span></>} description="Consultez les pointages par date et exportez-les au format CSV.">
      <button className="button primary" onClick={download}><Icon name="download" size={16} /> Exporter CSV</button>
    </PageHeader>
    {error && <p className="form-error" role="alert">{error}</p>}
    <section className="panel activity-panel"><div className="attendance-toolbar">
      <label className="date-filter">Du <input type="date" value={from} max={to} onChange={changeFilter(setFrom)} /></label>
      <label className="date-filter">Au <input type="date" value={to} min={from} onChange={changeFilter(setTo)} /></label>
      <select className="filter-select" value={type} onChange={changeFilter(setType)}><option value="all">Toutes les catégories</option>{entityTypes.filter((item) => !workspace || (workspace.type === 'school' ? item.id !== 'training' : item.id === 'training')).map((item) => <option value={item.id} key={item.id}>{item.label}</option>)}</select>
      <select className="filter-select" value={status} onChange={changeFilter(setStatus)}><option value="all">Tous les statuts</option>{attendanceStatuses.map((item) => <option value={item.id} key={item.id}>{item.label}</option>)}</select>
      <strong>{total} résultat(s)</strong>
    </div>
      <div className="table-wrap"><table><thead><tr><th>DATE</th><th>SÉANCE</th><th>PERSONNE</th>{!workspace && <th>ESPACE</th>}<th>CATÉGORIE</th><th>GROUPE / FONCTION</th><th>STATUT</th><th>HEURE</th><th>SOURCE</th><th>NOTE</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id}><td>{row.date}</td><td>{row.sessionTitle || '—'}</td><td><strong>{row.entity.firstName} {row.entity.lastName}</strong></td>{!workspace && <td>{row.entity.workspace?.name || '—'}</td>}<td>{entityTypes.find((item) => item.id === row.entity.entityType)?.label}</td><td>{row.entity.groupName || '—'}</td><td><Status value={row.status} /></td><td>{row.checkInAt ? new Date(row.checkInAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '—'}</td><td>{row.source === 'qr' ? 'QR' : row.source === 'automatic' ? 'Automatique' : 'Manuel'}</td><td>{row.note || '—'}</td></tr>)}{!rows.length && <tr><td className="empty-row" colSpan={!workspace ? 10 : 9}>Aucun pointage pour ces filtres.</td></tr>}</tbody></table></div>
      <div className="table-footer"><span>Page {page} · {Math.ceil(total / pageSize)} page(s)</span><div className="pagination"><button disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>‹</button><button className="current">{page}</button><button disabled={page >= Math.ceil(total / pageSize)} onClick={() => setPage((current) => current + 1)}>›</button></div></div>
    </section>
  </>;
}

function App() {
  const [token, setToken] = useState(() => localStorage.getItem('presencehub-token'));
  const [user, setUser] = useState(null);
  const [active, setActive] = useState('dashboard');
  const [workspaces, setWorkspaces] = useState([]);
  const [workspaceId, setWorkspaceId] = useState('');
  const [theme, setTheme] = useState(() => localStorage.getItem('presencehub-theme') === 'light' ? 'light' : 'dark');
  const [toast, setToast] = useState('');
  const [authLoading, setAuthLoading] = useState(Boolean(token));
  const notify = (message) => { setToast(message); window.setTimeout(() => setToast(''), 2600); };

  async function refreshWorkspaces() {
    if (!token) return;
    const nextWorkspaces = await api('/api/workspaces', { token });
    setWorkspaces(nextWorkspaces);
    if (user?.role === 'admin' && workspaceId && !nextWorkspaces.some((workspace) => workspace.active && String(workspace.id) === workspaceId)) {
      setWorkspaceId('');
      setActive('dashboard');
    }
  }

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('presencehub-theme', theme);
  }, [theme]);

  useEffect(() => {
    if (!token) { setAuthLoading(false); return; }
    api('/api/auth/me', { token }).then(({ user: currentUser }) => {
      setUser(currentUser);
      setWorkspaceId(currentUser.role === 'admin' ? '' : String(currentUser.workspaceId || ''));
    }).catch(() => {
      localStorage.removeItem('presencehub-token');
      setToken(null);
      setUser(null);
    }).finally(() => setAuthLoading(false));
  }, [token]);

  useEffect(() => {
    if (!token || !user) { setWorkspaces([]); return; }
    refreshWorkspaces().catch((requestError) => notify(requestError.message));
  }, [token, user]);

  function onLogin(result) {
    localStorage.setItem('presencehub-token', result.token);
    setToken(result.token);
    setUser(result.user);
    setWorkspaceId(result.user.role === 'admin' ? '' : String(result.user.workspaceId || ''));
    setActive('dashboard');
  }
  function logout() {
    localStorage.removeItem('presencehub-token');
    setToken(null);
    setUser(null);
    setWorkspaces([]);
    setWorkspaceId('');
    setActive('dashboard');
  }

  if (authLoading) return <main className="login-shell"><p className="muted">Vérification de la session…</p></main>;
  if (!token || !user) return <Login onLogin={onLogin} theme={theme} onToggleTheme={() => setTheme((current) => current === 'light' ? 'dark' : 'light')} />;
  const selectedWorkspace = user.role === 'admin'
    ? workspaces.find((workspace) => String(workspace.id) === workspaceId) || null
    : workspaces.find((workspace) => workspace.id === user.workspaceId) || user.workspace || workspaces[0] || null;
  const scopedWorkspaceId = user.role === 'admin' ? workspaceId : String(user.workspaceId || '');
  const availableTypes = entityTypes.filter((type) =>
    !selectedWorkspace || (selectedWorkspace.type === 'school' ? type.id !== 'training' : type.id === 'training')
  );
  const nav = [
    ...navBase,
    ...(availableTypes.some((type) => type.id !== 'training') ? [
      { id: 'nav-school', label: 'ÉTABLISSEMENT', section: true },
      ...availableTypes.filter((type) => type.id !== 'training').map(({ id, label, icon }) => ({ id, label, icon }))
    ] : []),
    ...(availableTypes.some((type) => type.id === 'training') ? [
      { id: 'nav-training', label: 'CENTRE DE FORMATION', section: true },
      ...availableTypes.filter((type) => type.id === 'training').map(({ id, label, icon }) => ({ id, label, icon }))
    ] : []),
    ...(!selectedWorkspace || selectedWorkspace.reportsEnabled !== false ? navReports : []),
    ...(!selectedWorkspace || selectedWorkspace.attendanceAlertsEnabled !== false ? [
      { id: 'alertes', label: 'Alertes de présence', icon: 'chart' }
    ] : []),
    ...(user.role === 'admin' ? [
      { id: 'nav-admin', label: 'ADMINISTRATION', section: true },
      { id: 'espaces', label: 'Espaces de gestion', icon: 'grid' },
      { id: 'groupes', label: 'Classes & groupes', icon: 'users' },
      { id: 'utilisateurs', label: 'Utilisateurs', icon: 'users' },
      ...(selectedWorkspace ? [{ id: 'parametres', label: 'Fonctionnalités', icon: 'settings' }] : [])
    ] : [])
  ];
  const selectedEntityType = entityTypes.find((item) => item.id === active);
  let content;
  if (active === 'dashboard') content = <Dashboard token={token} onNavigate={setActive} workspaceId={scopedWorkspaceId} workspace={selectedWorkspace} />;
  else if (active === 'presences') content = <Attendance token={token} user={user} notify={notify} workspaceId={scopedWorkspaceId} workspace={selectedWorkspace} />;
  else if (selectedEntityType && availableTypes.some((type) => type.id === active)) content = <EntityManager type={active} token={token} user={user} notify={notify} workspaceId={scopedWorkspaceId} workspaces={workspaces} workspace={selectedWorkspace} />;
  else if (active === 'espaces' && user.role === 'admin') content = <WorkspaceManager token={token} notify={notify} onRefresh={refreshWorkspaces} />;
  else if (active === 'groupes' && user.role === 'admin') content = <GroupManager token={token} notify={notify} workspaceId={scopedWorkspaceId} workspace={selectedWorkspace} />;
  else if (active === 'utilisateurs' && user.role === 'admin') content = <UserManager token={token} notify={notify} />;
  else if (active === 'parametres' && user.role === 'admin') content = <WorkspaceSettings token={token} workspace={selectedWorkspace} onRefresh={refreshWorkspaces} notify={notify} />;
  else if (active === 'rapports' && (!selectedWorkspace || selectedWorkspace.reportsEnabled !== false)) content = <Reports token={token} workspaceId={scopedWorkspaceId} workspace={selectedWorkspace} />;
  else if (active === 'alertes' && (!selectedWorkspace || selectedWorkspace.attendanceAlertsEnabled !== false)) content = <Notifications token={token} workspaceId={scopedWorkspaceId} notify={notify} />;
  else content = <Dashboard token={token} onNavigate={setActive} workspaceId={scopedWorkspaceId} workspace={selectedWorkspace} />;

  return <div className="app-shell"><aside className="sidebar">
    <div className="brand"><span className="brand-mark">PH</span><span>Presence<span>Hub</span></span></div>
    <div className="workspace"><span className="workspace-dot" /><div>{user.role === 'admin' ? <><small>Espace de travail</small><select className="workspace-select" value={workspaceId} onChange={(event) => { setWorkspaceId(event.target.value); setActive('dashboard'); }}><option value="">Tous les espaces</option>{workspaces.filter((workspace) => workspace.active).map((workspace) => <option value={workspace.id} key={workspace.id}>{workspace.name}</option>)}</select></> : <><strong>{selectedWorkspace?.name || 'Espace non attribué'}</strong><small>{selectedWorkspace?.type === 'training_center' ? 'Centre de formation' : 'Établissement scolaire'}</small></>}</div></div>
    <nav>{nav.map((item) => item.section ? <p className="nav-section" key={item.id}>{item.label}</p> : <button key={item.id} className={active === item.id ? 'nav-item active' : 'nav-item'} onClick={() => setActive(item.id)}><Icon name={item.icon} size={18} /><span>{item.label}</span></button>)}</nav>
    <div className="sidebar-bottom"><button className="profile" onClick={logout}><span className="avatar profile-avatar">{user.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span><span><strong>{user.name}</strong><small>{user.role === 'admin' ? 'Administrateur' : 'Utilisateur'}</small></span><Icon name="logout" size={16} /></button></div>
  </aside><main className="main"><header className="topbar"><div className="breadcrumb"><span>PresenceHub</span><b>/</b><strong>{nav.find((item) => item.id === active)?.label || 'Tableau de bord'}</strong></div><div className="top-actions"><span className="top-date">{new Date().toLocaleDateString('fr-FR', { dateStyle: 'long' })}</span><button className="logout-button theme-toggle" onClick={() => setTheme((current) => current === 'light' ? 'dark' : 'light')} aria-label={theme === 'light' ? 'Activer le mode sombre' : 'Activer le mode clair'}><Icon name={theme === 'light' ? 'moon' : 'sun'} size={16} />{theme === 'light' ? 'Mode sombre' : 'Mode clair'}</button><button className="logout-button" onClick={logout}><Icon name="logout" size={16} /> Déconnexion</button></div></header><div className="content">{content}</div></main>{toast && <div className="toast"><span className="toast-check">✓</span>{toast}</div>}</div>;
}

createRoot(document.getElementById('root')).render(<App />);
