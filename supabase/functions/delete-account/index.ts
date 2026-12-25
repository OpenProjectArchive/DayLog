import { withSupabase } from 'npm:@supabase/server@1';

/** Deletes the signed-in person. Every table refers to the account, so their rows go with it. */
export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    if (req.method !== 'POST') return Response.json({ error: 'method' }, { status: 405 });
    const { error } = await ctx.supabaseAdmin.auth.admin.deleteUser(ctx.userClaims!.id);
    if (error) {
      console.error('Could not delete an account', error.message);
      return Response.json({ error: 'delete' }, { status: 500 });
    }
    return Response.json({ deleted: true });
  }),
};
