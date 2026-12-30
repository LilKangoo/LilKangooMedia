// Fixed redirect. The callback never sees a provider access token.
export default async function callback(req) {
  const q = new URL(req.url).searchParams;
  const fields = new URLSearchParams({
    state: q.get("state") || "",
    code: q.get("code") || "",
  });
  return new Response(null, {
    status: 303,
    headers: {
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      Location:
        "https://lilkangoomedia.com/admin-marketing.html#oauth=" +
        encodeURIComponent(fields.toString()),
    },
  });
}
