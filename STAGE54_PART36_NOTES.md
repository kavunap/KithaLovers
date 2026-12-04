# KithaLovers Stage 54 – Part 36

## Chat attachment operations extraction

This part continues from the Part 35 baseline and adds:

- `src/hooks/messaging/useChatAttachments.ts`

The hook owns attachment upload progress, validation, message creation, private storage upload, attachment metadata creation, cleanup on failure, and signed-URL downloads.

`src/pages/MessagingPages.tsx` now delegates attachment upload/download to the hook. Existing behavior is retained:

- Accepted types: JPG, PNG, WebP, PDF, and TXT.
- Empty files and files larger than 10 MB are rejected.
- Files are stored in the `chat-attachments` bucket under a match/user-specific path.
- Attachment metadata is saved in `message_attachments`.
- A failed upload removes any uploaded object and soft-deletes the message created for it.
- Downloads use a short-lived 60-second signed URL.
- Successful uploads refresh conversation extras and media assets.

No database migration is required. No changes to the visual design or message UI are intended.

## Apply and verify

1. Extract this ZIP over the existing KithaLovers project, replacing files when prompted.
2. Run `npm install` if dependencies are not installed.
3. Run `npm run build`.

The ZIP structure was checked. A full TypeScript/Vite build was not independently verified in the packaging environment because dependency installation timed out; the project owner should run the build locally.
