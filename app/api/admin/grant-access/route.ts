export async function POST(request: Request) {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return Response.json({ error: "Sign in to grant admin access." }, { status: 401 });
  }

  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const response = await fetch(new URL("/functions/v1/grant-admin-access", supabaseUrl), {
      method: "POST",
      headers: {
        Authorization: authorization,
        apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        "Content-Type": "application/json",
      },
      body: await request.text(),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });

    if (response.status >= 500 || response.status === 404) {
      return Response.json(
        { error: "We could not confirm the result. Refresh the admin list before trying again." },
        { status: 502 },
      );
    }

    return Response.json(await response.json(), { status: response.status });
  } catch {
    return Response.json(
      { error: "We could not confirm the result. Refresh the admin list before trying again." },
      { status: 502 },
    );
  }
}
