import { useState } from 'react';
import axios from 'axios';
import {
  ArrowDownToLine, BusFront, CalendarDays, Check, CircleAlert, ClipboardList, Code2,
  Play, RotateCcw, Route, ScanLine, SquareTerminal, Ticket, X, XCircle,
} from 'lucide-react';
import { groups, originalDeparture, resolveRequest, scenarios, type Captures, type Group, type Scenario } from './scenarios';

interface Result {
  status: number | null;
  body: unknown;
  milliseconds: number;
  passed: boolean;
}

const groupIcons = {
  trips: CalendarDays,
  assignments: ClipboardList,
  tickets: Ticket,
  luggage: ScanLine,
  cancellation: XCircle,
};

const httpLabels: Record<number, string> = {
  200: 'OK',
  201: 'Created',
  404: 'Not Found',
  409: 'Conflict',
};

function formatStatus(status: number) {
  return [status, httpLabels[status]].filter(Boolean).join(' ');
}

function JsonView({ text }: { text: string }) {
  const tokens = text.split(/("(?:[^"\\]|\\.)*"(?=\s*:)|"(?:[^"\\]|\\.)*"|\b(?:true|false|null)\b|\b\d+(?:\.\d+)?\b)/g);
  return (
    <pre className="json"><code>{tokens.map((token, index) => {
      if (index % 2 === 0) return token;
      const color = token.startsWith('"') ? (/^\s*:/.test(tokens[index + 1] ?? '') ? 'key' : 'string') : 'literal';
      return <span className={color} key={index}>{token}</span>;
    })}</code></pre>
  );
}

async function sendScenario(scenario: Scenario, captures: Captures, departure: string): Promise<Result> {
  const { path, body, missing } = resolveRequest(scenario, captures, departure);
  const start = performance.now();
  try {
    if (missing.length) throw new Error(`Run ${missing.join(', ')} successfully first.`);
    const response = await axios.request<unknown>({
      method: scenario.method,
      url: path,
      data: body ? JSON.parse(body) : undefined,
      timeout: 12_000,
      validateStatus: () => true,
    });
    const data = response.data;
    const error = typeof data === 'object' && data !== null && 'error' in data ? data.error : undefined;
    return {
      status: response.status,
      body: data,
      milliseconds: Math.round(performance.now() - start),
      passed: response.status === scenario.expectedStatus
        && (scenario.expectedMessage === undefined || error === scenario.expectedMessage),
    };
  } catch (error) {
    const detail = axios.isAxiosError(error) ? 'Make sure the local Express API is running on port 3000.' : String(error);
    return { status: null, body: { error: detail }, milliseconds: Math.round(performance.now() - start), passed: false };
  }
}

export default function App() {
  const [activeGroup, setActiveGroup] = useState<Group>('trips');
  const [selectedId, setSelectedId] = useState(scenarios[0].id);
  const [departure, setDeparture] = useState(originalDeparture.slice(0, 16));
  const [captures, setCaptures] = useState<Captures>({});
  const [results, setResults] = useState<Record<number, Result>>({});
  const [runningId, setRunningId] = useState<number | null>(null);
  const [runningSuite, setRunningSuite] = useState(false);

  const selected = scenarios[selectedId];
  const group = groups.find(item => item.id === activeGroup)!;
  const groupCases = scenarios.filter(item => item.group === activeGroup);
  const GroupIcon = groupIcons[activeGroup];
  const result = results[selectedId];
  const passed = Object.values(results).filter(item => item.passed).length;
  const busy = runningSuite || runningId !== null;
  const validDeparture = Boolean(departure) && Number.isFinite(Date.parse(departure + 'Z'));
  const request = resolveRequest(selected, captures, validDeparture ? departure : originalDeparture);

  function clearResults() {
    setResults({});
    setCaptures({});
  }

  function showScenario(scenario: Scenario) {
    setActiveGroup(scenario.group);
    setSelectedId(scenario.id);
  }

  async function runCases(cases: Scenario[]) {
    if (busy || !validDeparture) return;
    const suite = cases.length > 1;
    const currentCaptures = suite ? {} : { ...captures };
    if (suite) {
      clearResults();
      setRunningSuite(true);
    }
    try {
      for (const scenario of cases) {
        showScenario(scenario);
        setRunningId(scenario.id);
        const outcome = await sendScenario(scenario, currentCaptures, departure);
        setResults(previous => ({ ...previous, [scenario.id]: outcome }));
        if (!outcome.passed) break;
        if (scenario.name) {
          currentCaptures[scenario.name] = outcome.body;
          setCaptures({ ...currentCaptures });
        }
      }
    } finally {
      setRunningId(null);
      setRunningSuite(false);
    }
  }

  return (
    <div className="shell">
      <aside className="sidebar" aria-label="Scenario groups">
        <div className="brand">
          <span className="brand-icon"><BusFront size={23} strokeWidth={2.1} /></span>
          <div><strong>MayanRoute</strong><span>API workspace</span></div>
        </div>
        <nav>
          <h2>Test flows</h2>
          {groups.map(item => {
            const Icon = groupIcons[item.id];
            const groupSize = scenarios.filter(scenario => scenario.group === item.id).length;
            return (
              <button
                className={item.id === activeGroup ? 'nav-item active' : 'nav-item'}
                aria-current={item.id === activeGroup ? 'true' : undefined}
                key={item.id}
                onClick={() => showScenario(scenarios.find(scenario => scenario.group === item.id)!)}
              >
                <Icon size={18} />
                <span>{item.label}</span>
                <small>{groupSize}</small>
              </button>
            );
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="progress-heading"><span>Suite progress</span><strong>{passed}/{scenarios.length}</strong></div>
          <progress value={passed} max={scenarios.length} aria-label="Passing scenarios" />
          <button className="text-button" disabled={busy || Object.keys(results).length === 0} onClick={clearResults}>
            <RotateCcw size={15} /> Clear results
          </button>
        </div>
      </aside>

      <main className="main">
        <header className="page-header">
          <div>
            <h1>API Test Console</h1>
            <p>Run the MayanRoute request scenarios and inspect the actual responses.</p>
          </div>
          <button className="button primary suite-button" onClick={() => void runCases(scenarios)} disabled={busy || !validDeparture}>
            <Play size={17} fill="currentColor" /> {runningSuite ? 'Running suite…' : 'Run all cases'}
          </button>
        </header>

        <section className="toolbar" aria-label="Test settings">
          <div className="endpoint"><Route size={18} /><div><span>Local API</span><code>localhost:3000/api</code></div></div>
          <div className="departure">
            <label htmlFor="departure">Demo departure</label>
            <input id="departure" type="datetime-local" value={departure} disabled={busy} onChange={event => {
              setDeparture(event.target.value);
              clearResults();
            }} />
          </div>
          <p>Choose a new departure before rerunning the suite. Existing database records remain.</p>
        </section>

        <section className="workspace" aria-label={group.label}>
          <div className="panel cases">
            <div className="panel-heading">
              <span className="panel-icon"><GroupIcon size={19} /></span>
              <div><h2>{group.label}</h2><p>{groupCases.length} scenarios</p></div>
            </div>
            <ul>
              {groupCases.map(scenario => {
                const outcome = results[scenario.id];
                return (
                  <li key={scenario.id}>
                    <button className={scenario.id === selectedId ? 'case active' : 'case'} onClick={() => showScenario(scenario)} aria-pressed={scenario.id === selectedId}>
                      <span className="case-title">{scenario.title}</span>
                      <span className="case-meta">
                        <span className={`method ${scenario.method.toLowerCase()}`}>{scenario.method}</span>
                        <span className={scenario.expectedStatus >= 400 ? 'expected rejection' : 'expected'}>{formatStatus(scenario.expectedStatus)}</span>
                        {runningId === scenario.id && <span className="spinner" role="status" aria-label="Running" />}
                        {outcome && runningId !== scenario.id && (outcome.passed
                          ? <Check className="case-result success" size={17} aria-label="Passed" />
                          : <X className="case-result failure" size={17} aria-label="Failed" />)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="details">
            <section className="panel request-panel" aria-label="Request">
              <div className="panel-heading request-heading">
                <span className="panel-icon"><Code2 size={20} /></span>
                <div><h2>Request</h2><p>{selected.title}</p></div>
                <button className="button secondary" disabled={busy || !validDeparture || request.missing.length > 0} onClick={() => void runCases([selected])}>
                  <Play size={15} fill="currentColor" /> {runningId === selectedId ? 'Sending…' : 'Send request'}
                </button>
              </div>
              <div className="request-content">
                <div className="route-line"><span className={`method ${selected.method.toLowerCase()}`}>{selected.method}</span><code>{request.path}</code></div>
                {request.missing.length > 0 && <p className="dependency"><CircleAlert size={16} /> Run {request.missing.join(', ')} first to fill this request.</p>}
                {request.body ? <JsonView text={request.body} /> : <p className="no-body">This request has no body.</p>}
              </div>
            </section>

            <section className="panel response-panel" aria-label="Response" aria-live="polite">
              <div className="panel-heading response-heading">
                <span className="panel-icon"><SquareTerminal size={19} /></span>
                <div><h2>Response</h2><p>Expected {formatStatus(selected.expectedStatus)}</p></div>
                {result && <span className={result.passed ? 'outcome success' : 'outcome failure'}>
                  {result.passed ? <Check size={15} /> : <X size={15} />}
                  {result.passed ? 'Passed' : 'Failed'}
                </span>}
              </div>
              {result ? (
                <div className="response-content">
                  <div className="response-meta">
                    <span className={result.status === null || result.status >= 400 ? 'actual rejection' : 'actual'}>
                      {result.status === null ? 'Request failed' : formatStatus(result.status)}
                    </span>
                    <span>{result.milliseconds} ms</span>
                  </div>
                  <JsonView text={typeof result.body === 'string' ? result.body : JSON.stringify(result.body, null, 2) ?? ''} />
                  {!result.passed && selected.expectedMessage && <p className="expected-message">Expected error: {selected.expectedMessage}</p>}
                </div>
              ) : (
                <div className="empty-response">
                  <ArrowDownToLine size={22} />
                  <p>{runningId === selectedId ? 'Waiting for the API…' : 'No response yet'}</p>
                  {runningId !== selectedId && <span>Send this request to see the status and response body.</span>}
                </div>
              )}
            </section>
          </div>
        </section>
      </main>
    </div>
  );
}
