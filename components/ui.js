const P = {
  back: 'M19 12H5M12 19l-7-7 7-7',
  home: 'M3 10.5 12 3l9 7.5M5 9v11h14V9M9 20v-6h6v6',
  check: 'M5 12.5l4.5 4.5L19 7.5', pause: 'M9 6v12M15 6v12', x: 'M6 6l12 12M18 6L6 18',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1',
  search: 'M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14zM21 21l-4.3-4.3', lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3',
  cal: 'M5 6h14v14H5zM5 10h14M9 3v4M15 3v4', inbox: 'M4 13l2-8h12l2 8M4 13v6h16v-6M4 13h5l1 2h4l1-2h5',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM5 20a7 7 0 0 1 14 0', plus: 'M12 5v14M5 12h14',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  refresh: 'M20 7v5h-5M4 17v-5h5M5.6 9a7 7 0 0 1 11.6-2L20 12M4 12l2.8 5a7 7 0 0 0 11.6-2',
  video: 'M4 7.5h10a2.5 2.5 0 0 1 2.5 2.5v4A2.5 2.5 0 0 1 14 16.5H4A2.5 2.5 0 0 1 1.5 14v-4A2.5 2.5 0 0 1 4 7.5zM17.5 10.5L22 7.5v9l-4.5-3z',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6',
  folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 9h18',
  share: 'M18 8a3 3 0 1 0-2.8-4M6 14a3 3 0 1 0 0-6M18 22a3 3 0 1 0-2.8-4M8.6 10.6l6.8-3.2M8.6 13.4l6.8 3.2',
  download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4 M7 10l5 5 5-5 M12 15V3',
  external: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6 M15 3h6v6 M10 14L21 3',
  upload: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4 M17 8l-5-5-5 5 M12 3v12',
  chat: 'M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5z',
  send: 'M22 2 11 13 M22 2 15 22 11 13 2 9 22 2z',
  phone: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.4 19.4 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.2-1.3a2 2 0 0 1 2.1-.5c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.8 2.1z',
  mic: 'M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v3M8 22h8',
  image: 'M4 4h16v16H4zM8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM20 15l-5-5L5 20',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4',
};

export function Icon({ n, s = 18, style, className, strokeWidth = 2 }) {
  return (
    <svg
      width={s}
      height={s}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      style={{ display: 'inline-block', verticalAlign: 'middle', flexShrink: 0, ...style }}
    >
      <path d={P[n]} />
    </svg>
  );
}

export function Av({ name, small }) {
  let h = 0;
  for (const ch of String(name || '?')) h = (h * 31 + ch.charCodeAt(0)) % 360;
  const initials = String(name || '?').trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  return <span className={'av' + (small ? ' s' : '')} style={{ '--h': h }}>{initials}</span>;
}

export function Logo({ h = 48, style, src = '/logo.png' }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="Go Kite Travel & Tours" className="logo" style={{ height: h, ...style }} />;
}

export function LoadingState({ label = 'Preparing your workspace' }) {
  return (
    <div className="loading-screen" role="status" aria-label={label} aria-live="polite">
      <div className="loading-indicator" aria-hidden="true">
        <span className="loading-mark" />
        <span className="loading-dots">
          <i />
          <i />
          <i />
        </span>
      </div>
    </div>
  );
}

export const LBL = { proceed: 'Proceed', hold: 'Hold', reject: 'Rejected', scheduled: 'Awaiting feedback', complete: 'Onboarded' };
export const ICO = { proceed: 'check', hold: 'pause', reject: 'x' };
export const COL = { scheduled: ['acc', 'accb'], proceed: ['ok', 'okb'], hold: ['hd', 'hdb'], reject: ['no', 'nob'] };
export const DESC = { proceed: 'Move to the next stage', hold: 'Need more time or information', reject: 'Not the right fit right now' };

export const rname = (r) => 'Round ' + r.round_no + (r.name && r.name !== 'Round ' + r.round_no ? ' · ' + r.name : '');
export const toISO = (v) => (v ? new Date(v).toISOString() : null);

export const fmt = (t) => {
  if (!t) return '';
  const d = new Date(t);
  return isNaN(d) ? '' : d.toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
};

export const rel = (t) => {
  if (!t) return '';
  const m = Math.round((Date.now() - new Date(t).getTime()) / 6e4);
  if (m < 1) return 'just now';
  if (m < 60) return m + 'm ago';
  const h = Math.round(m / 60);
  return h < 24 ? h + 'h ago' : Math.round(h / 24) + 'd ago';
};

export async function api(url, opt = {}) {
  const isFormData = typeof FormData !== 'undefined' && opt.body instanceof FormData;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutMs = Number.isFinite(opt.timeoutMs) ? opt.timeoutMs : 30000;
  let timer = null;

  if (controller) {
    timer = setTimeout(() => controller.abort(), timeoutMs);
  }

  let r;
  try {
    r = await fetch(url, {
      method: opt.method || 'GET',
      headers: isFormData ? undefined : { 'Content-Type': 'application/json' },
      body: isFormData ? opt.body : opt.body ? JSON.stringify(opt.body) : undefined,
      signal: controller?.signal,
    });
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw Object.assign(new Error('The server is taking too long to respond. Please try again.'), { status: 504 });
    }
    throw Object.assign(new Error('Unable to reach the server. Please check your connection and try again.'), { status: 0 });
  } finally {
    if (timer) clearTimeout(timer);
  }
  let d = null;
  try { d = await r.json(); } catch {}
  if (!r.ok) {
    throw Object.assign(
      new Error((d && d.error) || 'Something went wrong. Please try again.'),
      { status: r.status, code: d?.code, setupUrl: d?.setupUrl },
    );
  }
  return d;
}
