import React, { useEffect, useMemo, useState } from 'react';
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
  { id: 'presences', label: 'Présences', icon: 'check' },
  ...entityTypes.map(({ id, label, icon }) => ({ id, label, icon })),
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
    <p className="muted">Connectez-vous pour gérer les présences de votre établissement.</p>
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

function Dashboard({ token, onNavigate }) {
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState('');
  const [date, setDate] = useState(localDate());
  useEffect(() => {
    let active = true;
    api(`/api/dashboard?date=${date}`, { token }).then((nextSummary) => {
      if (active) { setSummary(nextSummary); setError(''); }
    }).catch((requestError) => { if (active) setError(requestError.message); });
    return () => { active = false; };
  }, [token, date]);

  return <>
    <PageHeader kicker="SUIVI QUOTIDIEN" title={<>Bonjour, <span>voici votre journée.</span></>} description="Vue d’ensemble des présences et des entités de votre établissement.">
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
      {entityTypes.map((type) => <button className="panel category-card" key={type.id} onClick={() => onNavigate(type.id)}>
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
      <div className="table-wrap"><table><thead><tr><th>PERSONNE</th><th>CATÉGORIE</th><th>GROUPE / FONCTION</th><th>STATUT</th></tr></thead><tbody>
        {(summary?.recent || []).map((row) => <tr key={row.id}><td><strong>{row.firstName} {row.lastName}</strong></td><td>{entityTypes.find((type) => type.id === row.entityType)?.label}</td><td>{row.groupName || '—'}</td><td><Status value={row.status} /></td></tr>)}
        {!summary?.recent?.length && <tr><td colSpan="4" className="empty-row">Aucun pointage enregistré pour cette date.</td></tr>}
      </tbody></table></div>
    </section>
  </>;
}

function EntityManager({ type, token, user, notify }) {
  const [rows, setRows] = useState([]);
  const [groups, setGroups] = useState([]);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [form, setForm] = useState(null);
  const [details, setDetails] = useState(null);
  const [saving, setSaving] = useState(false);
  const selectedType = entityTypes.find((item) => item.id === type);

  async function refresh() {
    try {
      const [entities, availableGroups] = await Promise.all([
        api(`/api/entities?type=${type}`, { token }),
        api(`/api/groups?type=${type}`, { token })
      ]);
      setRows(entities);
      setGroups(availableGroups);
      setError('');
    }
    catch (requestError) { setError(requestError.message); }
  }
  useEffect(() => { refresh(); }, [type, token]);

  const filtered = useMemo(() => rows.filter((row) => `${row.firstName} ${row.lastName} ${row.groupName || ''} ${row.email || ''}`.toLowerCase().includes(query.toLowerCase())), [rows, query]);
  function updateField(event) { setForm({ ...form, [event.target.name]: event.target.value }); }

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const editing = Boolean(form.id);
      await api(editing ? `/api/entities/${form.id}` : '/api/entities', {
        token, method: editing ? 'PATCH' : 'POST',
        body: JSON.stringify({ firstName: form.firstName, lastName: form.lastName, groupId: form.groupId ? Number(form.groupId) : null, email: form.email, entityType: type })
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
      await api(`/api/entities/${row.id}`, { token, method: 'DELETE' });
      await refresh();
      notify('Entité désactivée.');
    } catch (requestError) { setError(requestError.message); }
  }

  async function showDetails(row) {
    try { setDetails(await api(`/api/entities/${row.id}`, { token })); setError(''); }
    catch (requestError) { setError(requestError.message); }
  }

  return <>
    <PageHeader kicker="ANNUAIRE" title={<>{selectedType.label} <span>.</span></>} description={`Consultez et gérez les fiches ${selectedType.singular}s.`}>
      {user.role === 'admin' && <button className="button primary" onClick={() => setForm({ firstName: '', lastName: '', groupName: '', email: '' })}><Icon name="plus" size={17} /> Ajouter</button>}
    </PageHeader>
    {error && <p className="form-error" role="alert">{error}</p>}
    {details && <section className="panel entity-details"><div className="panel-heading"><div><p className="panel-kicker">FICHE ENTITÉ</p><h2>{details.firstName} {details.lastName}</h2></div><button className="link-button" onClick={() => setDetails(null)}>Fermer</button></div><div className="detail-grid"><span>Catégorie<strong>{selectedType.label}</strong></span><span>Classe / groupe<strong>{details.group?.name || details.groupName || 'Non renseigné'}</strong></span><span>Email<strong>{details.email || 'Non renseigné'}</strong></span><span>État<strong>{details.active ? 'Actif' : 'Désactivé'}</strong></span></div></section>}
    {form && <form className="panel entity-form" onSubmit={submit}>
      <h2>{form.id ? 'Modifier une fiche' : 'Nouvelle fiche'}</h2>
      <label className="form-field">Prénom<input name="firstName" required value={form.firstName} onChange={updateField} /></label>
      <label className="form-field">Nom<input name="lastName" required value={form.lastName} onChange={updateField} /></label>
      <label className="form-field">Classe / service / formation<select name="groupId" value={form.groupId || ''} onChange={updateField}><option value="">Aucun groupe</option>{groups.map((group) => <option value={group.id} key={group.id}>{group.name}{group.academicYear ? ` · ${group.academicYear}` : ''}</option>)}</select></label>
      <label className="form-field">Email<input name="email" type="email" value={form.email} onChange={updateField} /></label>
      <div className="form-actions"><button type="button" className="button secondary-button" onClick={() => setForm(null)}>Annuler</button><button className="button primary" disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button></div>
    </form>}
    <section className="panel activity-panel"><div className="panel-heading"><div><p className="panel-kicker">LISTE</p><h2>{rows.length} fiche(s)</h2></div><label className="search-box small"><Icon name="search" size={16} /><input placeholder="Rechercher..." value={query} onChange={(event) => setQuery(event.target.value)} /></label></div>
      <div className="table-wrap"><table><thead><tr><th>PERSONNE</th><th>GROUPE / FONCTION</th><th>EMAIL</th>{user.role === 'admin' && <th>ACTIONS</th>}</tr></thead><tbody>
        {filtered.map((row) => <tr key={row.id}><td><button className="link-button" onClick={() => showDetails(row)}>{row.firstName} {row.lastName}</button></td><td>{row.group?.name || row.groupName || '—'}</td><td>{row.email || '—'}</td>{user.role === 'admin' && <td className="row-actions"><button className="link-button" onClick={() => setForm({ ...row, groupId: row.groupId ? String(row.groupId) : '' })}>Modifier</button><button className="link-button danger-link" onClick={() => remove(row)}>Désactiver</button></td>}</tr>)}
        {!filtered.length && <tr><td colSpan={user.role === 'admin' ? 4 : 3} className="empty-row">Aucune fiche trouvée.</td></tr>}
      </tbody></table></div>
    </section>
  </>;
}

function GroupManager({ token, notify }) {
  const [groups, setGroups] = useState([]);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function refresh() {
    try { setGroups(await api('/api/groups', { token })); setError(''); }
    catch (requestError) { setError(requestError.message); }
  }
  useEffect(() => { refresh(); }, [token]);

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const editing = Boolean(form.id);
      const body = { name: form.name, academicYear: form.academicYear, description: form.description };
      if (!editing) body.entityType = form.entityType;
      await api(editing ? `/api/groups/${form.id}` : '/api/groups', {
        token, method: editing ? 'PATCH' : 'POST', body: JSON.stringify(body)
      });
      setForm(null);
      await refresh();
      notify(editing ? 'Groupe modifié.' : 'Classe ou groupe créé.');
    } catch (requestError) { setError(requestError.message); }
    finally { setSaving(false); }
  }

  async function deactivate(group) {
    if (!window.confirm(`Désactiver « ${group.name} » ?`)) return;
    try {
      await api(`/api/groups/${group.id}`, { token, method: 'DELETE' });
      await refresh();
      notify('Groupe désactivé.');
    } catch (requestError) { setError(requestError.message); }
  }

  return <>
    <PageHeader kicker="STRUCTURE DE L’ÉTABLISSEMENT" title={<>Classes & <span>groupes.</span></>} description="Organisez les élèves en classes, le personnel en services et les participants en groupes de formation." />
    {error && <p className="form-error" role="alert">{error}</p>}
    <form className="panel entity-form" onSubmit={submit}>
      <h2>{form?.id ? 'Modifier le groupe' : 'Créer une classe ou un groupe'}</h2>
      <label className="form-field">Nom<input required maxLength="120" value={form?.name || ''} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
      <label className="form-field">Catégorie<select disabled={Boolean(form?.id)} value={form?.entityType || 'student'} onChange={(event) => setForm({ ...form, entityType: event.target.value })}>{entityTypes.map((type) => <option value={type.id} key={type.id}>{type.label}</option>)}</select></label>
      <label className="form-field">Année scolaire (facultatif)<input maxLength="20" placeholder="2026-2027" value={form?.academicYear || ''} onChange={(event) => setForm({ ...form, academicYear: event.target.value })} /></label>
      <label className="form-field">Description (facultatif)<input maxLength="255" value={form?.description || ''} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
      <div className="form-actions">{form?.id && <button type="button" className="button secondary-button" onClick={() => setForm(null)}>Annuler</button>}<button className="button primary" disabled={saving}>{saving ? 'Enregistrement…' : form?.id ? 'Enregistrer' : 'Créer'}</button></div>
    </form>
    <section className="panel activity-panel"><div className="panel-heading"><div><p className="panel-kicker">STRUCTURE ACTIVE</p><h2>{groups.length} classe(s) / groupe(s)</h2></div></div>
      <div className="table-wrap"><table><thead><tr><th>NOM</th><th>CATÉGORIE</th><th>ANNÉE</th><th>PERSONNES</th><th>ACTIONS</th></tr></thead><tbody>
        {groups.map((group) => <tr key={group.id}><td><strong>{group.name}</strong>{group.description && <span className="secondary block">{group.description}</span>}</td><td>{groupLabel(group)}</td><td>{group.academicYear || '—'}</td><td>{group._count?.entities ?? 0}</td><td className="row-actions"><button className="link-button" onClick={() => setForm({ ...group })}>Modifier</button><button className="link-button danger-link" onClick={() => deactivate(group)}>Désactiver</button></td></tr>)}
        {!groups.length && <tr><td className="empty-row" colSpan="5">Aucune classe ou groupe défini.</td></tr>}
      </tbody></table></div>
    </section>
  </>;
}

function Attendance({ token, notify }) {
  const [date, setDate] = useState(localDate());
  const [type, setType] = useState('all');
  const [groupFilter, setGroupFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [savingId, setSavingId] = useState(null);
  const [query, setQuery] = useState('');

  async function refresh() {
    try {
      const result = await api(`/api/attendance?date=${date}`, { token });
      setRows(result.rows.map((row) => ({ ...row, draftStatus: row.status || '', draftNote: row.note || '' })));
      setError('');
    } catch (requestError) { setError(requestError.message); }
  }
  useEffect(() => { refresh(); }, [date, token]);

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
  async function save(row) {
    if (!row.draftStatus) { setError('Choisissez un statut avant d’enregistrer.'); return; }
    setSavingId(row.id);
    try {
      await api('/api/attendance', { token, method: 'POST', body: JSON.stringify({ entityId: row.id, date, status: row.draftStatus, note: row.draftNote }) });
      await refresh();
      notify(`Présence enregistrée pour ${row.firstName} ${row.lastName}.`);
    } catch (requestError) { setError(requestError.message); }
    finally { setSavingId(null); }
  }

  function exportCsv() {
    const header = ['Prénom', 'Nom', 'Catégorie', 'Groupe / fonction', 'Date', 'Statut', 'Note'];
    const lines = visibleRows.map((row) => [row.firstName, row.lastName, entityTypes.find((item) => item.id === row.entityType)?.label, row.groupName, date, attendanceStatuses.find((item) => item.id === row.status)?.label || 'Non pointé', row.note]);
    const csv = [header, ...lines].map((line) => line.map((value) => `"${String(value || '').replaceAll('"', '""')}"`).join(';')).join('\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
    link.download = `presences-${date}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  return <>
    <PageHeader kicker="SUIVI QUOTIDIEN" title={<>Gestion des <span>présences.</span></>} description="Choisissez la population à pointer, puis affinez par groupe ou formation.">
      <button className="button secondary-button" onClick={exportCsv}><Icon name="download" size={16} /> Exporter CSV</button>
    </PageHeader>
    {error && <p className="form-error" role="alert">{error}</p>}
    <section className="attendance-category-picker" aria-label="Choisir la population à pointer">
      <button className={`panel category-choice ${type === 'all' ? 'selected' : ''}`} onClick={() => { setType('all'); setGroupFilter('all'); }}>
        <span className="metric-icon cyan"><Icon name="grid" size={18} /></span><span className="category-choice-copy"><strong>Toutes les catégories</strong><small>Vue complète de l’établissement</small></span><b>{rows.length}</b>
      </button>
      {entityTypes.map((item) => {
        const count = rows.filter((row) => row.entityType === item.id).length;
        return <button key={item.id} className={`panel category-choice ${type === item.id ? 'selected' : ''}`} onClick={() => { setType(item.id); setGroupFilter('all'); }}>
          <span className={`metric-icon ${item.tone}`}><Icon name={item.icon} size={18} /></span><span className="category-choice-copy"><strong>{item.label}</strong><small>Choisir cette catégorie</small></span><b>{count}</b>
        </button>;
      })}
    </section>
    <section className="panel activity-panel"><div className="attendance-toolbar">
      <label className="date-filter">Date <input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
      <select className="filter-select" value={groupFilter} onChange={(event) => setGroupFilter(event.target.value)}><option value="all">Tous les groupes / formations</option>{groups.map(([groupKey, name]) => <option value={groupKey} key={groupKey}>{name}</option>)}</select>
      <select className="filter-select" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">Tous les statuts</option><option value="unmarked">Non pointés</option>{attendanceStatuses.map((status) => <option value={status.id} key={status.id}>{status.label}</option>)}</select>
      <label className="search-box small"><Icon name="search" size={16} /><input placeholder="Rechercher..." value={query} onChange={(event) => setQuery(event.target.value)} /></label>
    </div><div className="table-wrap"><table><thead><tr><th>PERSONNE</th><th>CATÉGORIE / GROUPE</th><th>STATUT</th><th>NOTE</th><th>ACTION</th></tr></thead><tbody>
      {visibleRows.map((row) => <tr key={row.id}><td><strong>{row.firstName} {row.lastName}</strong></td><td>{entityTypes.find((item) => item.id === row.entityType)?.label}<span className="secondary block">{row.groupName || '—'}</span></td><td><select className="status-select" value={row.draftStatus} onChange={(event) => setRows((current) => current.map((item) => item.id === row.id ? { ...item, draftStatus: event.target.value } : item))}><option value="">Non pointé</option>{attendanceStatuses.map((status) => <option value={status.id} key={status.id}>{status.label}</option>)}</select></td><td><input className="note-input" placeholder="Facultatif" value={row.draftNote} onChange={(event) => setRows((current) => current.map((item) => item.id === row.id ? { ...item, draftNote: event.target.value } : item))} /></td><td><button className="link-button" disabled={savingId === row.id} onClick={() => save(row)}>{savingId === row.id ? '…' : 'Enregistrer'}</button></td></tr>)}
      {!visibleRows.length && <tr><td colSpan="5" className="empty-row">Aucune entité active pour ces critères.</td></tr>}
    </tbody></table></div><div className="table-footer"><span>{visibleRows.length} entité(s) affichée(s)</span><span>{visibleRows.filter((row) => row.status).length} pointée(s)</span></div></section>
  </>;
}

function UserManager({ token, notify }) {
  const [users, setUsers] = useState([]);
  const emptyForm = { name: '', email: '', password: '', role: 'user' };
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  async function refresh() {
    try { setUsers(await api('/api/users', { token })); setError(''); }
    catch (requestError) { setError(requestError.message); }
  }
  useEffect(() => { refresh(); }, [token]);
  async function submit(event) {
    event.preventDefault();
    try {
      const editing = Boolean(form.id);
      const body = { name: form.name, email: form.email, role: form.role };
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
      <label className="form-field">Rôle<select value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}><option value="user">Utilisateur</option><option value="admin">Administrateur</option></select></label>
      <div className="form-actions">{form.id && <button type="button" className="button secondary-button" onClick={() => setForm(emptyForm)}>Annuler</button>}<button className="button primary">{form.id ? 'Enregistrer' : 'Créer le compte'}</button></div>
    </form>
    <section className="panel activity-panel"><div className="panel-heading"><div><p className="panel-kicker">COMPTES</p><h2>{users.length} utilisateur(s)</h2></div></div><div className="table-wrap"><table><thead><tr><th>NOM</th><th>EMAIL</th><th>RÔLE</th><th>ACTIONS</th></tr></thead><tbody>{users.map((user) => <tr key={user.id}><td><strong>{user.name}</strong></td><td>{user.email}</td><td>{user.role === 'admin' ? 'Administrateur' : 'Utilisateur'}</td><td className="row-actions"><button className="link-button" onClick={() => setForm({ ...user, password: '' })}>Modifier</button><button className="link-button danger-link" onClick={() => remove(user)}>Supprimer</button></td></tr>)}</tbody></table></div></section>
  </>;
}

function Reports({ token }) {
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
    api(`/api/attendance/history?${new URLSearchParams({ from, to, type, status, page: String(page), limit: String(pageSize) })}`, { token })
      .then((data) => { setRows(data.rows); setTotal(data.total); setError(''); })
      .catch((requestError) => { setError(requestError.message); setRows([]); setTotal(0); });
  }, [from, to, type, status, page, token]);
  async function download() {
    try {
      const params = { from, to, type, status, page: '1', limit: '100' };
      const firstPage = await api(`/api/attendance/history?${new URLSearchParams(params)}`, { token });
      const allRows = [...firstPage.rows];
      for (let currentPage = 2; currentPage <= firstPage.pages; currentPage += 1) {
        const pageResult = await api(`/api/attendance/history?${new URLSearchParams({ ...params, page: String(currentPage) })}`, { token });
        allRows.push(...pageResult.rows);
      }
      const lines = [['Prénom', 'Nom', 'Type', 'Groupe / fonction', 'Date', 'Statut', 'Note'], ...allRows.map((row) => [row.entity.firstName, row.entity.lastName, row.entity.entityType, row.entity.groupName || '', row.date, row.status, row.note])];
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
    <PageHeader kicker="EXPORT & HISTORIQUE" title={<>Rapports de <span>présence.</span></>} description="Consultez les pointages par date et exportez-les au format CSV.">
      <button className="button primary" onClick={download}><Icon name="download" size={16} /> Exporter CSV</button>
    </PageHeader>
    {error && <p className="form-error" role="alert">{error}</p>}
    <section className="panel activity-panel"><div className="attendance-toolbar">
      <label className="date-filter">Du <input type="date" value={from} max={to} onChange={changeFilter(setFrom)} /></label>
      <label className="date-filter">Au <input type="date" value={to} min={from} onChange={changeFilter(setTo)} /></label>
      <select className="filter-select" value={type} onChange={changeFilter(setType)}><option value="all">Toutes les catégories</option>{entityTypes.map((item) => <option value={item.id} key={item.id}>{item.label}</option>)}</select>
      <select className="filter-select" value={status} onChange={changeFilter(setStatus)}><option value="all">Tous les statuts</option>{attendanceStatuses.map((item) => <option value={item.id} key={item.id}>{item.label}</option>)}</select>
      <strong>{total} résultat(s)</strong>
    </div>
      <div className="table-wrap"><table><thead><tr><th>DATE</th><th>PERSONNE</th><th>CATÉGORIE</th><th>GROUPE / FONCTION</th><th>STATUT</th><th>NOTE</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id}><td>{row.date}</td><td><strong>{row.entity.firstName} {row.entity.lastName}</strong></td><td>{entityTypes.find((item) => item.id === row.entity.entityType)?.label}</td><td>{row.entity.groupName || '—'}</td><td><Status value={row.status} /></td><td>{row.note || '—'}</td></tr>)}{!rows.length && <tr><td className="empty-row" colSpan="6">Aucun pointage pour ces filtres.</td></tr>}</tbody></table></div>
      <div className="table-footer"><span>Page {page} · {Math.ceil(total / pageSize)} page(s)</span><div className="pagination"><button disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>‹</button><button className="current">{page}</button><button disabled={page >= Math.ceil(total / pageSize)} onClick={() => setPage((current) => current + 1)}>›</button></div></div>
    </section>
  </>;
}

function App() {
  const [token, setToken] = useState(() => localStorage.getItem('presencehub-token'));
  const [user, setUser] = useState(null);
  const [active, setActive] = useState('dashboard');
  const [theme, setTheme] = useState(() => localStorage.getItem('presencehub-theme') === 'light' ? 'light' : 'dark');
  const [toast, setToast] = useState('');
  const [authLoading, setAuthLoading] = useState(Boolean(token));
  const notify = (message) => { setToast(message); window.setTimeout(() => setToast(''), 2600); };

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('presencehub-theme', theme);
  }, [theme]);

  useEffect(() => {
    if (!token) { setAuthLoading(false); return; }
    api('/api/auth/me', { token }).then(({ user: currentUser }) => setUser(currentUser)).catch(() => {
      localStorage.removeItem('presencehub-token');
      setToken(null);
      setUser(null);
    }).finally(() => setAuthLoading(false));
  }, []);

  function onLogin(result) {
    localStorage.setItem('presencehub-token', result.token);
    setToken(result.token);
    setUser(result.user);
  }
  function logout() {
    localStorage.removeItem('presencehub-token');
    setToken(null);
    setUser(null);
    setActive('dashboard');
  }

  if (authLoading) return <main className="login-shell"><p className="muted">Vérification de la session…</p></main>;
  if (!token || !user) return <Login onLogin={onLogin} theme={theme} onToggleTheme={() => setTheme((current) => current === 'light' ? 'dark' : 'light')} />;
  const nav = user.role === 'admin' ? [...navBase, { id: 'groupes', label: 'Classes & groupes', icon: 'users' }, { id: 'utilisateurs', label: 'Utilisateurs', icon: 'users' }] : navBase;
  const selectedEntityType = entityTypes.find((item) => item.id === active);
  let content;
  if (active === 'dashboard') content = <Dashboard token={token} onNavigate={setActive} />;
  else if (active === 'presences') content = <Attendance token={token} notify={notify} />;
  else if (selectedEntityType) content = <EntityManager type={active} token={token} user={user} notify={notify} />;
  else if (active === 'groupes' && user.role === 'admin') content = <GroupManager token={token} notify={notify} />;
  else if (active === 'utilisateurs' && user.role === 'admin') content = <UserManager token={token} notify={notify} />;
  else if (active === 'rapports') content = <Reports token={token} />;
  else content = <Dashboard token={token} onNavigate={setActive} />;

  return <div className="app-shell"><aside className="sidebar">
    <div className="brand"><span className="brand-mark">PH</span><span>Presence<span>Hub</span></span></div>
    <div className="workspace"><span className="workspace-dot" /><div><strong>Établissement</strong><small>{user.role === 'admin' ? 'Vue administrateur' : 'Vue utilisateur'}</small></div></div>
    <nav>{nav.map((item) => <button key={item.id} className={active === item.id ? 'nav-item active' : 'nav-item'} onClick={() => setActive(item.id)}><Icon name={item.icon} size={18} /><span>{item.label}</span></button>)}</nav>
    <div className="sidebar-bottom"><button className="profile" onClick={logout}><span className="avatar profile-avatar">{user.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span><span><strong>{user.name}</strong><small>{user.role === 'admin' ? 'Administrateur' : 'Utilisateur'}</small></span><Icon name="logout" size={16} /></button></div>
  </aside><main className="main"><header className="topbar"><div className="breadcrumb"><span>PresenceHub</span><b>/</b><strong>{nav.find((item) => item.id === active)?.label}</strong></div><div className="top-actions"><span className="top-date">{new Date().toLocaleDateString('fr-FR', { dateStyle: 'long' })}</span><button className="logout-button theme-toggle" onClick={() => setTheme((current) => current === 'light' ? 'dark' : 'light')} aria-label={theme === 'light' ? 'Activer le mode sombre' : 'Activer le mode clair'}><Icon name={theme === 'light' ? 'moon' : 'sun'} size={16} />{theme === 'light' ? 'Mode sombre' : 'Mode clair'}</button><button className="logout-button" onClick={logout}><Icon name="logout" size={16} /> Déconnexion</button></div></header><div className="content">{content}</div></main>{toast && <div className="toast"><span className="toast-check">✓</span>{toast}</div>}</div>;
}

createRoot(document.getElementById('root')).render(<App />);
