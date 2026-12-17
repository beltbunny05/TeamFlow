import { useEffect, useState } from 'react'
import { PageHeader } from '../../components/PageHeader'
import { EmptyState, ErrorMessage, LoadingState } from '../../components/Feedback'
import { FormActions, FormHeading } from '../../components/FormActions'
import { FormField, Input } from '../../components/ui/Form'
import { TEAM_API_URL } from '../../app/config'
import { request } from '../../services/httpClient'

const EMPTY = { identification: '', primaryRole: '', active: true, initialLocation: '' }
export function EmployeePage({ initialAction, initialEntityId, contextualReturn = false }) {
  const [items, setItems] = useState([]); const [form, setForm] = useState(EMPTY); const [editing, setEditing] = useState(null); const [selectedEmployee, setSelectedEmployee] = useState(null); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [saving, setSaving] = useState(false)
  const load = async () => { setLoading(true); try { const result = await request(TEAM_API_URL, '/employees'); setItems(result.content || []) } catch (e) { setError(e.message) } finally { setLoading(false) } }
  useEffect(() => { load() }, [])
  useEffect(() => { if (initialAction === 'create') { setEditing('new'); setForm(EMPTY) } }, [initialAction])
  useEffect(() => {
    if (!initialEntityId) return undefined
    let active = true
    setLoading(true)
    request(TEAM_API_URL, `/employees/${initialEntityId}`)
      .then((employee) => { if (active) setSelectedEmployee(employee) })
      .catch((loadError) => { if (active) setError(loadError.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [initialEntityId])
  const save = async (event) => { event.preventDefault(); setSaving(true); setError(''); try { await request(TEAM_API_URL, editing ? `/employees/${editing}` : '/employees', { method: editing ? 'PUT' : 'POST', body: JSON.stringify(form) }); setEditing(null); setForm(EMPTY); await load() } catch (e) { setError(e.message) } finally { setSaving(false) } }
  return <section><PageHeader title="Funcionários" description="Cadastre recursos individuais sem alterar a composição original das equipes." actionLabel={editing ? 'Cancelar edição' : 'Novo funcionário'} onAction={() => { setEditing(editing ? null : 'new'); setForm(EMPTY) }} />{error && <ErrorMessage>{error}</ErrorMessage>}{initialEntityId && selectedEmployee ? <div className="content-section detail-page"><button className="back-button" type="button" onClick={() => contextualReturn ? window.history.back() : setSelectedEmployee(null)}>← {contextualReturn ? 'Voltar ao planejamento' : 'Voltar para funcionários'}</button><EmployeeDetails employee={selectedEmployee} /></div> : <div className="content-section"><form className="form-layout" onSubmit={save}><FormHeading eyebrow={editing ? 'EDIÇÃO' : 'CADASTRO RÁPIDO'} title={editing ? 'Editar funcionário' : 'Adicionar funcionário'} description="A função principal e a situação são dados do cadastro individual." /><FormField label="Nome ou identificador" required><Input required value={form.identification} onChange={e => setForm({ ...form, identification: e.target.value })} /></FormField><FormField label="Função principal" required><Input required value={form.primaryRole} onChange={e => setForm({ ...form, primaryRole: e.target.value })} /></FormField><FormField label="Localização inicial" description="Opcional"><Input value={form.initialLocation} onChange={e => setForm({ ...form, initialLocation: e.target.value })} /></FormField><label><input type="checkbox" checked={form.active} onChange={e => setForm({ ...form, active: e.target.checked })} /> Ativo</label><FormActions saving={saving} onCancel={() => { setEditing(null); setForm(EMPTY) }} /></form>{loading ? <LoadingState label="Carregando funcionários…" /> : items.length === 0 ? <EmptyState title="Nenhum funcionário cadastrado" description="Cadastre recursos individuais para permitir alocações específicas." /> : <div className="table-wrap"><table><thead><tr><th>Identificação</th><th>Função</th><th>Localização</th><th>Situação</th><th></th></tr></thead><tbody>{items.map(item => <tr key={item.id}><th>{item.identification}</th><td>{item.primaryRole}</td><td>{item.initialLocation || '—'}</td><td>{item.active ? 'Ativo' : 'Inativo'}</td><td><button className="text-button" type="button" onClick={() => { setEditing(item.id); setForm(item) }}>Editar</button></td></tr>)}</tbody></table></div>}</div>}</section>
}

function EmployeeDetails({ employee }) {
  return <div className="detail-content"><div className="detail-header"><FormHeading eyebrow="DETALHES DO FUNCIONÁRIO" title={employee.identification} /></div><dl className="facts-list"><div><dt>Função principal</dt><dd>{employee.primaryRole || 'Não informada'}</dd></div><div><dt>Localização inicial</dt><dd>{employee.initialLocation || 'Não informada'}</dd></div><div><dt>Situação</dt><dd>{employee.active ? 'Ativo' : 'Inativo'}</dd></div></dl></div>
}
