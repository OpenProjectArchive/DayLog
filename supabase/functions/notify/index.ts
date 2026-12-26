import { withSupabase } from 'npm:@supabase/server@1';
import { z } from 'npm:zod@4.6.7';

const Body = z.object({ to: z.uuid(), kind: z.enum(['cheer', 'request', 'accepted', 'focus', 'habit']) });

const texts = {
  ko: {
    cheer: (name: string) => `${name}님이 오늘 하루를 응원했어요`,
    request: (name: string) => `${name}님이 친구가 되고 싶어 해요`,
    accepted: (name: string) => `${name}님과 친구가 됐어요`,
    focus: (name: string) => `${name}님이 같이 집중하자고 해요`,
    habit: (name: string) => `${name}님이 습관을 함께하자고 해요`,
  },
  en: {
    cheer: (name: string) => `${name} cheered your day`,
    request: (name: string) => `${name} wants to be friends`,
    accepted: (name: string) => `You and ${name} are now friends`,
    focus: (name: string) => `${name} is focusing and saved you a seat`,
    habit: (name: string) => `${name} asked you to keep a habit together`,
  },
};

type Phone = { token: string; language: 'ko' | 'en' };
type Ticket = { status: 'ok' | 'error'; details?: { error?: string } };

export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    const body = Body.safeParse(await req.json().catch(() => null));
    if (!body.success) return Response.json({ error: 'invalid' }, { status: 400 });
    const { to, kind } = body.data;

    // The database decides: the cheer or request must exist, and repeats are held back.
    const { data: allowed, error } = await ctx.supabase.rpc('claim_notice', { recipient: to, notice: kind });
    if (error) return Response.json({ error: 'check' }, { status: 500 });
    if (!allowed) return Response.json({ sent: 0 });

    const [{ data: phones }, { data: sender }] = await Promise.all([
      ctx.supabaseAdmin.from('push_tokens').select('token, language').eq('user_id', to).returns<Phone[]>(),
      ctx.supabaseAdmin.from('profiles').select('handle, display_name').eq('id', ctx.userClaims!.id).single<{ handle: string; display_name: string }>(),
    ]);
    if (!phones?.length || !sender) return Response.json({ sent: 0 });

    const name = sender.display_name || sender.handle;
    const response = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(
        phones.map((p) => ({ to: p.token, body: texts[p.language][kind](name), data: { url: kind === 'focus' ? '/focus' : '/friends' }, channelId: 'friends' })),
      ),
    });
    if (!response.ok) {
      console.error('Expo push service answered', response.status);
      return Response.json({ error: 'push' }, { status: 502 });
    }

    // Phones that removed the app are forgotten.
    const { data: tickets } = (await response.json()) as { data: Ticket[] };
    const gone = phones.filter((_, i) => tickets[i]?.details?.error === 'DeviceNotRegistered').map((p) => p.token);
    if (gone.length) await ctx.supabaseAdmin.from('push_tokens').delete().in('token', gone);
    return Response.json({ sent: phones.length - gone.length });
  }),
};
