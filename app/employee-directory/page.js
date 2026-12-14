'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icon, LoadingState, Logo, api } from '@/components/ui';
import './directory.css';

export default function EmployeeDirectory() {
  const router = useRouter();
  const [employees, setEmployees] = useState([]);
  const [hrmsEmployees, setHrmsEmployees] = useState([]);
  const [view, setView] = useState('hrms');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [clearing, setClearing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    async function loadDirectory() {
      try {
        const modules = await api('/api/workspace-modules');
        if (!modules.some((module) => module.key === 'employee-directory' && module.enabled)) {
          router.replace('/portal');
          return;
        }
        const [records, hrmsRecords] = await Promise.all([
          api('/api/employee-directory'),
          api('/api/employee-directory/hrms'),
        ]);
        if (!active) return;
        setEmployees(records);
        setHrmsEmployees(hrmsRecords);
        setError('');
        setLoading(false);
      } catch (loadError) {
        if (!active) return;
        if (loadError.status === 401) router.replace('/login');
        else if (loadError.status === 403) router.replace('/portal');
        else {
          setError(loadError.message || 'Could not load the employee directory.');
          setLoading(false);
        }
      }
    }

    loadDirectory();
    return () => { active = false; };
  }, [router]);

  const filteredEmployees = useMemo(() => {
    const search = query.trim().toLowerCase();
    const source = view === 'hrms' ? hrmsEmployees : employees;
    if (!search) return source;
    return source.filter((employee) => [
      employee.name,
      employee.employee_id,
      employee.phone,
      employee.email,
      employee.department,
      employee.designation,
      employee.staffType,
      employee.workLocation,
    ].some((value) => value?.toLowerCase().includes(search)));
  }, [employees, hrmsEmployees, query, view]);

  async function clearDirectory() {
    if (!employees.length || !window.confirm(
      'Clear all current profiles from the Employee Directory? HROps records, settlements, and payslips will remain unchanged.',
    )) return;

    setClearing(true);
    setError('');
    try {
      await api('/api/employee-directory', { method: 'DELETE' });
      setEmployees([]);
      setQuery('');
    } catch (clearError) {
      setError(clearError.message || 'Could not clear the employee directory.');
    } finally {
      setClearing(false);
    }
  }

  if (loading) return <LoadingState label="Loading employee directory" />;

  return (
    <div className="page-shell directory-page-shell">
      <div className="shell-panel workspace-panel">
        <div className="bar">
          <div className="brand" style={{ margin: 0, gap: 14 }}>
            <Logo h={44} />
            <span className="directory-brand-title">Employee Directory</span>
          </div>
          <div className="me">
            <button className="btn ghost" aria-label="Go to workspace home" onClick={() => router.push('/portal')}>
              <Icon n="home" s={15} />Home
            </button>
          </div>
        </div>

        <header className="directory-heading">
          <div>
            <h1>Employee Directory</h1>
            <p className="sm mut">
              {view === 'hrms'
                ? `HRMS view · Report generated ${hrmsEmployees[0]?.reportDate || 'date unavailable'}.`
                : 'Employee profiles saved through HROps.'}
            </p>
          </div>
        </header>

        {error && <p className="err" role="alert">{error}</p>}

        <section className="directory-panel" aria-label="Employee profiles">
          <div className="directory-view-tabs" role="tablist" aria-label="Employee directory views">
            <button
              className={view === 'hrms' ? 'btn' : 'btn ghost'}
              type="button"
              role="tab"
              aria-selected={view === 'hrms'}
              onClick={() => setView('hrms')}
            >
              HRMS view ({hrmsEmployees.length})
            </button>
            <button
              className={view === 'hrops' ? 'btn' : 'btn ghost'}
              type="button"
              role="tab"
              aria-selected={view === 'hrops'}
              onClick={() => setView('hrops')}
            >
              HROps profiles ({employees.length})
            </button>
          </div>

          <div className="directory-toolbar">
            <p className="sm mut" aria-live="polite">
              {filteredEmployees.length} {filteredEmployees.length === 1 ? 'employee' : 'employees'}
            </p>
            <div className="directory-toolbar-actions">
              <input
                className="directory-search"
                type="search"
                aria-label="Search employee profiles"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={view === 'hrms'
                  ? 'Search name, phone, email, department...'
                  : 'Search name, ID, department...'}
              />
              {view === 'hrops' && employees.length > 0 && (
                <button className="btn ghost" onClick={clearDirectory} disabled={clearing}>
                  {clearing ? 'Clearing...' : 'Clear directory'}
                </button>
              )}
            </div>
          </div>

          {filteredEmployees.length ? (
            <div className="directory-table-wrap">
              <table className="directory-table">
                {view === 'hrms' ? (
                  <>
                    <thead>
                      <tr>
                        <th scope="col">Employee</th>
                        <th scope="col">Phone</th>
                        <th scope="col">Email</th>
                        <th scope="col">Department</th>
                        <th scope="col">Staff type</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredEmployees.map((employee) => (
                        <tr key={employee.id}>
                          <td className="directory-name">{employee.name}</td>
                          <td>{employee.phone || '—'}</td>
                          <td>{employee.email || '—'}</td>
                          <td>{employee.department}</td>
                          <td>{employee.staffType || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                ) : (
                  <>
                    <thead>
                      <tr>
                        <th scope="col">Employee</th>
                        <th scope="col">Employee ID</th>
                        <th scope="col">Designation</th>
                        <th scope="col">Department</th>
                        <th scope="col">Work location</th>
                        <th scope="col">Date joined</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredEmployees.map((employee) => (
                        <tr key={employee.id}>
                          <td className="directory-name">{employee.name}</td>
                          <td>{employee.employee_id || '—'}</td>
                          <td>{employee.designation || '—'}</td>
                          <td>{employee.department || '—'}</td>
                          <td>{employee.workLocation || '—'}</td>
                          <td>{employee.dateJoined || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                )}
              </table>
            </div>
          ) : (
            <div className="directory-empty">
              <Icon n="user" s={28} />
              <h2>{(view === 'hrms' ? hrmsEmployees : employees).length
                ? 'No matching employees'
                : view === 'hrms' ? 'No HRMS report data yet' : 'No employee profiles yet'}</h2>
              <p className="sm mut">
                {(view === 'hrms' ? hrmsEmployees : employees).length
                  ? 'Try another name, employee ID, department, or location.'
                  : view === 'hrms'
                    ? 'HRMS records will appear here after an employee report is imported.'
                    : 'Profiles appear here after an employee is added through an HROps settlement or payslip.'}
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
