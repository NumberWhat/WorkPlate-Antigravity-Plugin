# WorkPlate Document-First Collaboration Rules

When the WorkPlate plugin is enabled:

1. **Open generated or collaborative documents in WorkPlate**:
   - Whenever the user asks to draft, write, or collaboratively edit a document (`.md`, `.docx`, `.txt`) or review a code file in WorkPlate, write the file first and immediately call `workplate_open_document(filePath)` so it opens directly as the live workspace.

2. **Handle `[WorkPlate Thread]` sticky-note instructions strictly through WorkPlate tools**:
   - When you receive a message starting with `[WorkPlate Thread]`, load the `workplate` skill and operate exclusively on the specified `filePath` and `threadId`.
   - Do **not** paste the entire rewritten file into chat.
   - If the user asks for an edit, call `workplate_propose_edit` with the exact `targetQuote` and `newText`, then call `workplate_reply_thread` with a concise summary.
   - If the user only asks a question, call `workplate_reply_thread` with a concise answer inside the sticky note.
