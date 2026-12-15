// The three small web pages a person sees while connecting: sign in, choose a company,
// and allow the app. They call Better Auth's own endpoints.

const STYLE = `
body{font-family:system-ui,sans-serif;max-width:22rem;margin:3rem auto;padding:0 1rem}
input,select,button{font:inherit;width:100%;box-sizing:border-box;padding:.6rem;margin:.3rem 0}
#message{color:#b00020}
`;

// Shared by all pages. oauth_query carries the app's signed request through sign-in.
const HELPERS = `
const query = location.search.slice(1);
const message = document.getElementById("message");
async function call(path, body) {
  const response = await fetch("/api/auth" + path, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || data.error_description || "Something went wrong");
  return data;
}
function follow(data) {
  const next = data.url || data.redirect_uri || data.redirectURI;
  if (next) { location.href = next; return true; }
  return false;
}
`;

const PAGES: Record<string, { title: string; body: string; script: string }> = {
  "/login": {
    title: "Sign in to Stockroom",
    body: `
<form id="form">
  <input id="name" placeholder="Your name (only for a new account)" autocomplete="name">
  <input id="email" type="email" placeholder="Email" autocomplete="username" required>
  <input id="password" type="password" placeholder="Password (10 characters or more)" minlength="10" autocomplete="current-password" required>
  <button value="in">Sign in</button>
  <button value="up">Create account</button>
</form>`,
    script: `
document.getElementById("form").addEventListener("submit", async (event) => {
  event.preventDefault();
  message.textContent = "";
  const value = (id) => document.getElementById(id).value;
  const isNew = event.submitter.value === "up";
  const body = { email: value("email"), password: value("password") };
  if (isNew) body.name = value("name") || value("email").split("@")[0];
  if (query.includes("sig=")) body.oauth_query = query;
  try {
    const data = await call(isNew ? "/sign-up/email" : "/sign-in/email", body);
    if (!follow(data)) message.textContent = "You are signed in. Start connecting from your AI app.";
  } catch (error) { message.textContent = error.message; }
});`,
  },
  "/select-company": {
    title: "Choose a company",
    body: `<select id="company"></select><button id="go">Continue</button>`,
    script: `
const list = document.getElementById("company");
call("/organization/list").then((companies) => {
  for (const company of companies) list.add(new Option(company.name, company.id));
}).catch((error) => { message.textContent = error.message; });
document.getElementById("go").addEventListener("click", async () => {
  try {
    await call("/organization/set-active", { organizationId: list.value });
    follow(await call("/oauth2/continue", { postLogin: true, oauth_query: query }));
  } catch (error) { message.textContent = error.message; }
});`,
  },
  "/consent": {
    title: "Allow access?",
    body: `
<p><strong id="app">An app</strong> wants to read and change your notes in <strong id="company">your company</strong>.</p>
<p>It will return to: <code id="back"></code></p>
<button id="allow">Allow</button>
<button id="deny">Deny</button>`,
    script: `
const params = new URLSearchParams(query);
const set = (id, text) => { if (text) document.getElementById(id).textContent = text; };
set("back", params.get("redirect_uri"));
call("/oauth2/public-client?client_id=" + encodeURIComponent(params.get("client_id") || ""))
  .then((client) => set("app", client.client_name)).catch(() => {});
call("/organization/get-full-organization").then((company) => set("company", company && company.name)).catch(() => {});
for (const [id, accept] of [["allow", true], ["deny", false]]) {
  document.getElementById(id).addEventListener("click", async () => {
    try { follow(await call("/oauth2/consent", { accept, oauth_query: query })); }
    catch (error) { message.textContent = error.message; }
  });
}`,
  },
};

export function authPage(pathname: string): Response | null {
  const page = PAGES[pathname];
  if (!page) return null;
  // Only our own script may run, and no other site may put this page in a frame.
  const nonce = crypto.randomUUID().replaceAll("-", "");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${page.title}</title>
<style nonce="${nonce}">${STYLE}</style></head><body><h1>${page.title}</h1>${page.body}
<p id="message" role="alert"></p>
<script nonce="${nonce}">${HELPERS}${page.script}</script></body></html>`;
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": `default-src 'none'; connect-src 'self'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`,
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
