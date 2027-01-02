F301 (`test/widget-source.test.ts`, `test/net-addr.test.ts`): a URL source's `method`, `headers`, `body` and `pick` (`WidgetSource`).

- **What may be** is widgetSchema.ts `urlBad`, one check for `sourceOk` (widget.json's and the store's), `widgetSet` (says why) and `manifestCheck`: header names
  (none that say where a request goes or how long it is), a line each, no token written out, no secret setting in the URL or the body.
- **Sent** by `urlText` (widgets.ts): the URL and the body filled with `typedOf(w)`, a header's value with its secrets too; each error through `masker`. A `user-agent` always (GitHub refuses
  none), `content-type: application/json` for a body that is JSON, unless a header of its own says otherwise. A body that is JSON
  as written is filled string by string (`bodyOf`), so a setting's quote or line break is escaped; any other is filled as it reads.
- **Redirects** (netAddr.ts `getFollow`): every header of its own is one of `secret`, dropped on the way to another origin; a 301, 302 or 303 goes on as a
  GET, a 307 or 308 with the body to another origin is refused. This Mac's own services: no redirect, as before.
- **Kept** is `picked`: `valueAt`'s path over the answer. Nothing there: an error, with GraphQL's `errors[0].message`, and the last data stays.
- **Said** before it's on (`widgetWhat`): the method, the address, the body, the headers by name and the secret settings in them. An agent can't change a setting a header names
  (`steering` reads the whole source).
- **On its card**: `UrlMore` (SettingsExtensions.tsx), a form saved whole.
