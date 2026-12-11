import requests from '../../rest_api/src/test.rest?raw';

export const groups = [
  { id: 'trips', label: 'Trip scheduling' },
  { id: 'assignments', label: 'Assignments' },
  { id: 'tickets', label: 'Ticketing' },
  { id: 'luggage', label: 'Luggage' },
  { id: 'cancellation', label: 'Cancellation' },
] as const;

export type Group = (typeof groups)[number]['id'];
export type Captures = Record<string, unknown>;

export interface Scenario {
  id: number;
  name?: string;
  title: string;
  group: Group;
  method: 'POST' | 'PATCH';
  path: string;
  body?: string;
  expectedStatus: number;
  expectedMessage?: string;
}

function groupFor(path: string): Group {
  if (path.endsWith('/cancel')) return 'cancellation';
  if (path.includes('/luggage')) return 'luggage';
  if (path.startsWith('/api/tickets')) return 'tickets';
  if (path.includes('/assign-')) return 'assignments';
  return 'trips';
}

export const originalDeparture = requests.match(/^@departure\s*=\s*(\S+)/m)![1];

export const scenarios = requests.trim().split(/^###\s+/m).slice(1).map((block, id): Scenario => {
  const lines = block.trimEnd().split(/\r?\n/);
  const requestLine = lines.findIndex(line => /^(POST|PATCH)\s+/.test(line));
  const [, method, path] = lines[requestLine].match(/^(POST|PATCH)\s+\{\{baseUrl\}\}(\S+)$/)!;
  const expected = block.match(/^# .*?Expected (\d+)(?:: (.+))?/m);
  const bodyStart = lines.findIndex((line, index) => index > requestLine && line.startsWith('{'));
  return {
    id,
    name: block.match(/^# @name (\w+)$/m)?.[1],
    title: lines[0],
    group: groupFor(path),
    method: method as Scenario['method'],
    path,
    body: bodyStart === -1 ? undefined : lines.slice(bodyStart).join('\n'),
    expectedStatus: expected ? Number(expected[1]) : method === 'POST' ? 201 : 200,
    expectedMessage: expected?.[2],
  };
});

function capturedValue(captures: Captures, name: string, propertyPath: string): unknown {
  return propertyPath.replace(/\[(\d+)\]/g, '.$1').split('.').reduce<unknown>((value, key) => (
    value !== null && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined
  ), captures[name]);
}

export function resolveRequest(scenario: Scenario, captures: Captures, departure: string) {
  const missing = new Set<string>();
  const timestamp = departure.length === 16 ? departure + ':00' : departure;
  const replace = (source: string) => source.replace(/\{\{([^}]+)\}\}/g, (token: string, variable: string) => {
    if (variable === 'departure') return timestamp;
    const reference = variable.match(/^(\w+)\.response\.body\.\$\.(.+)$/);
    if (!reference) return token;
    const [, name, propertyPath] = reference;
    const value = capturedValue(captures, name, propertyPath);
    if (value !== undefined) return String(value);
    missing.add(name);
    return token;
  });

  const path = replace(scenario.path);
  let body = scenario.body ? replace(scenario.body) : undefined;
  if (scenario.path.endsWith('/assign-platform') && body) {
    const shift = Date.parse(timestamp + 'Z') - Date.parse(originalDeparture + 'Z');
    body = body.replace(/("scheduled_(?:start|end)": ")([^"]+)(")/g, (_, prefix: string, time: string, suffix: string) => (
      prefix + new Date(Date.parse(time + 'Z') + shift).toISOString().slice(0, 19) + suffix
    ));
  }
  return { path, body, missing: [...missing] };
}
