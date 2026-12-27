# Google Drive migration plan

This directory is an isolated migration track. The existing Cloudflare Workers + R2 implementation remains intact until the replacement is implemented and tested.

## Target architecture

- Google Apps Script web app as the server-side entry point.
- Google Drive as the file-content store.
- Apps Script Properties / Drive metadata for application configuration and file metadata.
- Server-side admin authentication; no Google OAuth token or Drive credentials are exposed to visitors.
- Reuse the existing public and admin HTML/CSS where practical, while adapting browser calls to the Apps Script execution model.

## Initial supported scope

1. First-run administrator setup and secure sign-in.
2. Public, read-only file listing and search.
3. Administrator upload and file listing.
4. Download through a server-controlled route or a carefully permissioned Drive delivery URL.
5. Rename, move, and delete.
6. Mobile-friendly guest and admin pages.

Folder shares, password-protected share links, ZIP streaming, WebDAV, thumbnails, and multi-part large-file uploads are later scope and must not be advertised until implemented and tested.

## Important constraints

- Apps Script executions have time and quota limits; this is not a drop-in replacement for R2.
- Large files and high concurrency need separate validation. Do not assume the original R2 multipart uploader can be reused.
- Anonymous web-app access availability depends on the Google account / Workspace policy and must be confirmed during deployment.
- Never send Apps Script OAuth tokens, Drive credentials, or administrator secrets to browser code.
- Keep the original MIT LICENSE and upstream copyright notices unchanged.

## Migration rule

Do not modify or remove the original src/, public/, or Cloudflare deployment files until the Google Drive implementation has passed functional tests. Work only in this migration directory first; switch the default deployment only after explicit review.