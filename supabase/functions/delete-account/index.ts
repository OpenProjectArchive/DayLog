import { withSupabase } from 'npm:@supabase/server@1';

/** Deletes the signed-in person. Every table refers to the account, so their rows go with it. */
export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    if (req.method !== 'POST') return Response.json({ error: 'method' }, { status: 405 });
    // Files are not rows: nothing removes them along with the account.
    const photos = ctx.supabaseAdmin.storage.from('photos');
    const { id } = ctx.userClaims!;
    for (;;) {
      const { data, error } = await photos.list(id, { limit: 100 });
      const gone = error || !data.length ? { error } : await photos.remove(data.map((f) => `${id}/${f.name}`));
      if (gone.error) {
        console.error('Could not delete photos', gone.error.message);
        return Response.json({ error: 'photos' }, { status: 500 });
      }
      if (!data?.length) break;
    }
    const { error } = await ctx.supabaseAdmin.auth.admin.deleteUser(id);
    if (error) {
      console.error('Could not delete an account', error.message);
      return Response.json({ error: 'delete' }, { status: 500 });
    }
    return Response.json({ deleted: true });
  }),
};
