// Cloudflare Pages Function: POST /api/lead
// Receives the website enquiry form and creates a lead in Smart CRM.
//
// The CRM key is a secret, so it lives in the Pages environment (CRM_API_KEY),
// never in the browser bundle. CRM_HOOK_URL is optional and overrides the default.

const DEFAULT_HOOK = 'https://crm.smartcrmsolution.com/hook/website';
const SOURCE = 'Website - mystockfintech.com';

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

const clean = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

export async function onRequestPost({ request, env }) {
  if (!env.CRM_API_KEY) return json({ ok: false, error: 'Lead capture is not configured' }, 500);

  // Only accept submissions from our own pages.
  const origin = request.headers.get('Origin');
  const sameHost = (o) => {
    try {
      return new URL(o).host === new URL(request.url).host;
    } catch {
      return false;
    }
  };
  if (origin && !sameHost(origin)) {
    return json({ ok: false, error: 'Forbidden' }, 403);
  }

  let data;
  try {
    const type = request.headers.get('Content-Type') || '';
    data = type.includes('application/json')
      ? await request.json()
      : Object.fromEntries(await request.formData());
  } catch {
    return json({ ok: false, error: 'Invalid request' }, 400);
  }

  // Honeypot: pretend success so bots learn nothing.
  if (data.company) return json({ ok: true });

  const name = clean(data.name, 100);
  const phone = clean(data.phone, 20);
  const email = clean(data.email, 150);
  const course = clean(data.course, 100);
  const mode = clean(data.mode, 50);
  const note = String(data.message ?? '').trim().slice(0, 2000);

  if (!name || !/^[0-9+\s-]{10,15}$/.test(phone) || !/^\S+@\S+\.\S+$/.test(email)) {
    return json({ ok: false, error: 'Please enter a valid name, phone and email' }, 400);
  }

  const message = [
    course && `Interested in: ${course}`,
    mode && `Preferred mode: ${mode}`,
    note && `Message: ${note}`,
  ]
    .filter(Boolean)
    .join('\n');

  const lead = {
    name,
    phone,
    email,
    course,
    mode,
    message,
    source: SOURCE,
    page: request.headers.get('Referer') || '',
  };

  try {
    const res = await fetch(env.CRM_HOOK_URL || DEFAULT_HOOK, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': env.CRM_API_KEY },
      body: JSON.stringify(lead),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body.ok === false) {
      console.error('CRM rejected lead', res.status, JSON.stringify(body));
      return json({ ok: false, error: 'Could not save enquiry' }, 502);
    }
    return json({ ok: true });
  } catch (err) {
    console.error('CRM unreachable', err);
    return json({ ok: false, error: 'Could not save enquiry' }, 502);
  }
}
