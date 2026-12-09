// src/api.ts — D1 Database Controllers
// All SQL operations with parameterized .bind() queries
// Mutation endpoints require admin authentication

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
    },
  });
}

function error(message: string, status = 500): Response {
  return json({ error: message }, status);
}

// --- Auth ---

export function checkAuth(request: Request, env: Env): boolean {
  if (!env.ADMIN_KEY) return false;
  const authHeader = request.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const token = authHeader.slice(7);
  return token === env.ADMIN_KEY;
}

export async function authenticate(request: Request, env: Env): Promise<Response> {
  try {
    const body = (await request.json()) as { password: string };
    if (!env.ADMIN_KEY) {
      return error('ADMIN_KEY is not configured on the server', 500);
    }
    if (body.password === env.ADMIN_KEY) {
      return json({ authenticated: true });
    }
    return error('Invalid credentials', 401);
  } catch {
    return error('Invalid request body', 400);
  }
}

export const DEFAULT_SITE_SETTINGS = {
  display_name: 'Suraj Dhere',
  role: 'Software engineer & AI developer',
  intro: 'I build practical machine-learning tools and thoughtful software, from low-level foundations to systems running at the edge.',
  location: 'Nagpur, India',
  about_statement: 'I like taking a complicated idea, finding its useful shape, and building the system that makes it real.',
  about_detail: 'I’m a software engineer and AI developer based in Nagpur. My work moves between machine learning, backend architecture, and interfaces people can actually use. I care about clear trade-offs, resilient foundations, and shipping work that keeps improving.',
  skills: 'Python, C++, TypeScript, Machine learning, Cloudflare Workers, D1 / SQLite, React, Leaflet',
  curiosities: 'Machine learning, Cloud architecture, Useful interfaces',
  contact_email: '',
  contact_coordinate: '21.1498° N / 79.0806° E',
};

const SITE_SETTING_LIMITS: Record<keyof typeof DEFAULT_SITE_SETTINGS, number> = {
  display_name: 80,
  role: 100,
  intro: 320,
  location: 100,
  about_statement: 300,
  about_detail: 800,
  skills: 300,
  curiosities: 200,
  contact_email: 120,
  contact_coordinate: 80,
};

export async function getSiteSettings(env: Env, request?: Request): Promise<Response> {
  try {
    const { results } = await env.SUNDB.prepare(
      'SELECT setting_key, setting_value FROM site_settings'
    ).all<{ setting_key: string; setting_value: string }>();
    const settings = { ...DEFAULT_SITE_SETTINGS };

    for (const row of results) {
      if (Object.hasOwn(settings, row.setting_key)) {
        settings[row.setting_key as keyof typeof settings] = row.setting_value;
      }
    }

    // Never expose contact_email publicly; only return it to authenticated admin requests
    if (!request || !checkAuth(request, env)) {
      const { contact_email: _hidden, ...publicSettings } = settings;
      return json(publicSettings);
    }

    return json(settings);
  } catch (e: any) {
    return error(e.message);
  }
}

export async function updateSiteSettings(request: Request, env: Env): Promise<Response> {
  if (!checkAuth(request, env)) return error('Unauthorized', 401);

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const updates = Object.entries(SITE_SETTING_LIMITS).flatMap(([key, maxLength]) => {
      if (!(key in body)) return [];
      const value = body[key];
      if (typeof value !== 'string') return [];
      const settingValue = value.trim();
      if (!settingValue || settingValue.length > maxLength) return [];
      return [{ key, value: settingValue }];
    });

    if (updates.length === 0) {
      return error('Please provide valid values for profile fields', 400);
    }

    await env.SUNDB.batch(updates.map(({ key, value }) =>
      env.SUNDB.prepare(
        'INSERT INTO site_settings (setting_key, setting_value) VALUES (?, ?) ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value'
      ).bind(key, value)
    ));

    return json({ success: true });
  } catch (e: any) {
    return error(e.message);
  }
}

// --- Projects ---

export async function getProjects(env: Env): Promise<Response> {
  try {
    const { results } = await env.SUNDB.prepare('SELECT * FROM projects ORDER BY pinned DESC, sort_order ASC, id DESC').all();
    return json(results);
  } catch (e: any) {
    return error(e.message);
  }
}

export async function createProject(request: Request, env: Env): Promise<Response> {
  if (!checkAuth(request, env)) return error('Unauthorized', 401);
  try {
    const body = (await request.json()) as {
      name: string;
      status: string;
      category?: string;
      summary?: string;
      tech_tags?: string;
      live_url?: string;
      image_url?: string;
      action_label?: string;
      action_url?: string;
      sort_order?: number;
      pinned?: number;
    };
    if (!body.name || !body.status) return error('Missing name or status', 400);

    let sortOrder = body.sort_order;
    if (sortOrder === undefined) {
      const maxOrderRow = await env.SUNDB.prepare('SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM projects').first<{ max_order: number }>();
      sortOrder = (maxOrderRow?.max_order ?? -1) + 1;
    }

    await env.SUNDB.prepare(
      'INSERT INTO projects (name, status, category, summary, tech_tags, live_url, image_url, action_label, action_url, sort_order, pinned) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )
      .bind(
        body.name.trim(),
        body.status.trim(),
        body.category?.trim() || '',
        body.summary?.trim() || '',
        body.tech_tags?.trim() || '',
        body.live_url?.trim() || '',
        body.image_url?.trim() || '',
        body.action_label?.trim() || '',
        body.action_url?.trim() || '',
        sortOrder,
        body.pinned ? 1 : 0
      )
      .run();
    return json({ success: true }, 201);
  } catch (e: any) {
    return error(e.message);
  }
}

export async function updateProject(request: Request, env: Env, id: string): Promise<Response> {
  if (!checkAuth(request, env)) return error('Unauthorized', 401);
  try {
    const body = (await request.json()) as {
      name: string;
      status: string;
      category?: string;
      summary?: string;
      tech_tags?: string;
      live_url?: string;
      image_url?: string;
      action_label?: string;
      action_url?: string;
      sort_order?: number;
      pinned?: number;
    };
    if (!body.name || !body.status) return error('Missing name or status', 400);
    await env.SUNDB.prepare(
      'UPDATE projects SET name=?, status=?, category=?, summary=?, tech_tags=?, live_url=?, image_url=?, action_label=?, action_url=?, sort_order=?, pinned=? WHERE id=?'
    )
      .bind(
        body.name.trim(),
        body.status.trim(),
        body.category?.trim() || '',
        body.summary?.trim() || '',
        body.tech_tags?.trim() || '',
        body.live_url?.trim() || '',
        body.image_url?.trim() || '',
        body.action_label?.trim() || '',
        body.action_url?.trim() || '',
        body.sort_order !== undefined ? body.sort_order : 0,
        body.pinned ? 1 : 0,
        id
      )
      .run();
    return json({ success: true });
  } catch (e: any) {
    return error(e.message);
  }
}

export async function reorderProjects(request: Request, env: Env): Promise<Response> {
  if (!checkAuth(request, env)) return error('Unauthorized', 401);
  try {
    const body = (await request.json()) as { ids: number[] };
    if (!body.ids || !Array.isArray(body.ids)) return error('Missing or invalid ids list', 400);

    // Create batch statements to update sort_order for each project sequentially
    const statements = body.ids.map((id, index) => {
      return env.SUNDB.prepare('UPDATE projects SET sort_order = ? WHERE id = ?').bind(index, id);
    });

    await env.SUNDB.batch(statements);
    return json({ success: true });
  } catch (e: any) {
    return error(e.message);
  }
}

export async function deleteProject(env: Env, id: string, request: Request): Promise<Response> {
  if (!checkAuth(request, env)) return error('Unauthorized', 401);
  try {
    await env.SUNDB.prepare('DELETE FROM projects WHERE id=?').bind(id).run();
    return json({ success: true });
  } catch (e: any) {
    return error(e.message);
  }
}

// --- Posts ---

export async function getPosts(url: URL, env: Env): Promise<Response> {
  try {
    const type = url.searchParams.get('type');
    let query = 'SELECT * FROM posts';
    const params: string[] = [];
    if (type) { query += ' WHERE type = ?'; params.push(type); }
    query += ' ORDER BY created_at DESC';
    const { results } = await env.SUNDB.prepare(query).bind(...params).all();
    return json(results);
  } catch (e: any) {
    return error(e.message);
  }
}

export async function createPost(request: Request, env: Env): Promise<Response> {
  if (!checkAuth(request, env)) return error('Unauthorized', 401);
  try {
    const body = (await request.json()) as { title: string; content: string; type: string };
    if (!body.title || !body.content || !body.type) return error('Missing title, content, or type', 400);
    await env.SUNDB.prepare('INSERT INTO posts (title, content, type) VALUES (?, ?, ?)')
      .bind(body.title, body.content, body.type)
      .run();
    return json({ success: true }, 201);
  } catch (e: any) {
    return error(e.message);
  }
}

export async function updatePost(request: Request, env: Env, id: string): Promise<Response> {
  if (!checkAuth(request, env)) return error('Unauthorized', 401);
  try {
    const body = (await request.json()) as { title: string; content: string; type: string };
    if (!body.title || !body.content || !body.type) return error('Missing title, content, or type', 400);
    await env.SUNDB.prepare('UPDATE posts SET title=?, content=?, type=? WHERE id=?')
      .bind(body.title, body.content, body.type, id)
      .run();
    return json({ success: true });
  } catch (e: any) {
    return error(e.message);
  }
}

export async function deletePost(env: Env, id: string, request: Request): Promise<Response> {
  if (!checkAuth(request, env)) return error('Unauthorized', 401);
  try {
    await env.SUNDB.prepare('DELETE FROM posts WHERE id=?').bind(id).run();
    return json({ success: true });
  } catch (e: any) {
    return error(e.message);
  }
}

// --- Links ---

export async function getLinks(env: Env): Promise<Response> {
  try {
    const { results } = await env.SUNDB.prepare('SELECT * FROM links ORDER BY id ASC').all();
    return json(results);
  } catch (e: any) {
    return error(e.message);
  }
}

export async function createLink(request: Request, env: Env): Promise<Response> {
  if (!checkAuth(request, env)) return error('Unauthorized', 401);
  try {
    const body = (await request.json()) as { platform: string; url: string; category: string };
    if (!body.platform || !body.url || !body.category) return error('Missing platform, url, or category', 400);
    await env.SUNDB.prepare('INSERT INTO links (platform, url, category) VALUES (?, ?, ?)')
      .bind(body.platform, body.url, body.category)
      .run();
    return json({ success: true }, 201);
  } catch (e: any) {
    return error(e.message);
  }
}

export async function updateLink(request: Request, env: Env, id: string): Promise<Response> {
  if (!checkAuth(request, env)) return error('Unauthorized', 401);
  try {
    const body = (await request.json()) as { platform: string; url: string; category: string };
    if (!body.platform || !body.url || !body.category) return error('Missing platform, url, or category', 400);
    await env.SUNDB.prepare('UPDATE links SET platform=?, url=?, category=? WHERE id=?')
      .bind(body.platform, body.url, body.category, id)
      .run();
    return json({ success: true });
  } catch (e: any) {
    return error(e.message);
  }
}

export async function deleteLink(env: Env, id: string, request: Request): Promise<Response> {
  if (!checkAuth(request, env)) return error('Unauthorized', 401);
  try {
    await env.SUNDB.prepare('DELETE FROM links WHERE id=?').bind(id).run();
    return json({ success: true });
  } catch (e: any) {
    return error(e.message);
  }
}

// --- Admin Stats ---

export async function getAdminStats(request: Request, env: Env): Promise<Response> {
  if (!checkAuth(request, env)) return error('Unauthorized', 401);
  try {
    const [projectsRes, pinnedRes, postsRes, linksRes, inquiriesRes] = await Promise.all([
      env.SUNDB.prepare('SELECT COUNT(*) AS count FROM projects').first<{ count: number }>(),
      env.SUNDB.prepare('SELECT COUNT(*) AS count FROM projects WHERE pinned = 1').first<{ count: number }>(),
      env.SUNDB.prepare('SELECT COUNT(*) AS count FROM posts').first<{ count: number }>(),
      env.SUNDB.prepare('SELECT COUNT(*) AS count FROM links').first<{ count: number }>(),
      env.SUNDB.prepare('SELECT COUNT(*) AS count FROM inquiries').first<{ count: number }>().catch(() => ({ count: 0 })),
    ]);

    return json({
      projects: projectsRes?.count ?? 0,
      pinned_projects: pinnedRes?.count ?? 0,
      posts: postsRes?.count ?? 0,
      links: linksRes?.count ?? 0,
      inquiries: inquiriesRes?.count ?? 0,
    });
  } catch (e: any) {
    return error(e.message);
  }
}

// --- Inquiries / Contact Messages ---

// Helper to ensure inquiries table exists even if remote D1 migration wasn't manually executed
async function ensureInquiriesTable(env: Env): Promise<void> {
  try {
    await env.SUNDB.prepare(`
      CREATE TABLE IF NOT EXISTS inquiries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        subject TEXT,
        message TEXT NOT NULL,
        attachment_name TEXT,
        attachment_type TEXT,
        attachment_size INTEGER,
        attachment_data TEXT,
        status TEXT DEFAULT 'unread',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `).run();
  } catch (e) {
    console.warn('ensureInquiriesTable warning:', e);
  }
}

export async function submitContactMessage(
  request: Request,
  env: Env,
  ctx?: ExecutionContext
): Promise<Response> {
  try {
    await ensureInquiriesTable(env);

    const body = (await request.json()) as {
      name?: string;
      email?: string;
      subject?: string;
      message?: string;
      attachment?: {
        name: string;
        type?: string;
        size?: number;
        data: string;
      };
    };

    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim();
    const subject = String(body.subject || '').trim();
    const message = String(body.message || '').trim();

    if (!name || name.length > 100) {
      return error('Please enter your name (max 100 characters)', 400);
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || !emailRegex.test(email) || email.length > 120) {
      return error('Please enter a valid email address', 400);
    }
    if (!message || message.length > 5000) {
      return error('Please enter a message (max 5000 characters)', 400);
    }

    const hasAttachment = Boolean(body.attachment || (body as any).attachment_name);
    const attachment = hasAttachment ? {
      name: body.attachment?.name || (body as any).attachment_name || '',
      type: body.attachment?.type || (body as any).attachment_type || '',
      size: body.attachment?.size || (body as any).attachment_size || 0,
      data: body.attachment?.data || (body as any).attachment_data || '',
    } : undefined;

    const attachmentName = attachment ? String(attachment.name || '').slice(0, 200) : '';
    const attachmentType = attachment ? String(attachment.type || '').slice(0, 100) : '';
    const attachmentSize = attachment ? Number(attachment.size || 0) : 0;
    const attachmentData = attachment ? String(attachment.data || '') : '';

    if (attachmentSize > 5 * 1024 * 1024) {
      return error('Attachment must be under 5MB', 400);
    }

    await env.SUNDB.prepare(
      'INSERT INTO inquiries (name, email, subject, message, attachment_name, attachment_type, attachment_size, attachment_data, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )
      .bind(
        name,
        email,
        subject,
        message,
        attachmentName,
        attachmentType,
        attachmentSize,
        attachmentData,
        'unread'
      )
      .run();

    // Resolve destination Gmail privately on the server (secret first, then D1 setting)
    let recipientEmail = String((env as any).CONTACT_EMAIL || '').trim();
    if (!recipientEmail) {
      const row = await env.SUNDB.prepare(
        "SELECT setting_value FROM site_settings WHERE setting_key = 'contact_email'"
      ).first<{ setting_value: string }>().catch(() => null);
      recipientEmail = String(row?.setting_value || '').trim();
    }

    const emailPromises: Promise<any>[] = [];

    if ((env as any).RESEND_API_KEY && recipientEmail) {
      const resendAttachments = attachmentData && attachmentName ? [{
        filename: attachmentName,
        content: attachmentData.includes(',') ? attachmentData.split(',')[1] : attachmentData,
      }] : undefined;

      const fromAddress = String((env as any).RESEND_FROM || 'Project Sun <onboarding@resend.dev>').trim();

      emailPromises.push(
        fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${(env as any).RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromAddress,
            to: [recipientEmail],
            reply_to: email,
            subject: subject ? `[Project Sun] ${subject} from ${name}` : `New message from ${name} on Project Sun`,
            text: `Name: ${name}\nEmail: ${email}\n\nMessage:\n${message}\n\nAttachment: ${attachmentName || 'None'}`,
            attachments: resendAttachments,
          }),
          signal: AbortSignal.timeout(4000),
        }).catch((err) => console.error('Resend dispatch error:', err))
      );
    } else if ((env as any).WEB3FORMS_KEY) {
      emailPromises.push(
        fetch('https://api.web3forms.com/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            access_key: (env as any).WEB3FORMS_KEY,
            name,
            email,
            subject: subject || `New message from ${name} on Project Sun`,
            message,
          }),
          signal: AbortSignal.timeout(4000),
        }).catch((err) => console.error('Web3Forms dispatch error:', err))
      );
    } else if (recipientEmail) {
      // Fallback email forward via FormSubmit (kept server-side so recipient email is never exposed)
      emailPromises.push(
        fetch(`https://formsubmit.co/ajax/${encodeURIComponent(recipientEmail)}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
          },
          body: JSON.stringify({
            _subject: subject ? `[Project Sun] ${subject} from ${name}` : `New message from ${name} on Project Sun`,
            _replyto: email,
            name,
            email,
            message,
            attachment: attachmentName ? `${attachmentName} (${(attachmentSize / 1024).toFixed(1)} KB)` : 'None',
          }),
          signal: AbortSignal.timeout(4000),
        }).catch((err) => console.error('FormSubmit dispatch error:', err))
      );
    }

    if (emailPromises.length > 0) {
      const dispatch = Promise.allSettled(emailPromises);
      if (ctx) {
        ctx.waitUntil(dispatch);
      } else {
        await dispatch;
      }
    }

    return json({
      success: true,
      message: 'Thank you! Your message has been sent successfully.',
    });
  } catch (e: any) {
    return error(e.message);
  }
}

export async function getInquiries(request: Request, env: Env): Promise<Response> {
  if (!checkAuth(request, env)) return error('Unauthorized', 401);
  try {
    await ensureInquiriesTable(env);
    const { results } = await env.SUNDB.prepare(
      'SELECT id, name, email, subject, message, attachment_name, attachment_type, attachment_size, attachment_data, status, created_at FROM inquiries ORDER BY id DESC'
    ).all();
    return json(results);
  } catch (e: any) {
    return error(e.message);
  }
}

export async function deleteInquiry(env: Env, id: string, request: Request): Promise<Response> {
  if (!checkAuth(request, env)) return error('Unauthorized', 401);
  try {
    await env.SUNDB.prepare('DELETE FROM inquiries WHERE id=?').bind(id).run();
    return json({ success: true });
  } catch (e: any) {
    return error(e.message);
  }
}


