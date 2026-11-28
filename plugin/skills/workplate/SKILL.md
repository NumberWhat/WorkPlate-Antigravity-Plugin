---
name: workplate
description: Collaborate on local documents (.md, .docx, .doc, and code files) inside the WorkPlate interactive workspace using color-coded parallel sticky notes and inline diffs. Use when opening a file in WorkPlate or responding to a [WorkPlate Thread] sticky-note instruction.
---

# WorkPlate Collaboration Workflow

WorkPlate turns a local file into a live collaborative canvas with color-coded sticky notes. Each sticky note has a unique `threadId`, a `color`, an anchored text selection, and its own conversation history.

## 1. Opening a Document in WorkPlate

After creating or locating a file the user wants to work on interactively:
1. Call `workplate_open_document` with the absolute `filePath`.
2. Tell the user concisely that the file is open in WorkPlate and ready for direct edits or sticky-note annotations.

## 2. Responding to a `[WorkPlate Thread]` Sticky Note

When a message begins with `[WorkPlate Thread]`, it contains:
- `filePath`: absolute path to the document
- `threadId`: sticky note ID
- `anchorQuote` and `anchorLines`: the text the user selected
- `userInstruction`: the user's question or edit request

Follow this procedure:
1. If you need broader context beyond `anchorQuote`, call `workplate_get_document(filePath, threadId)`.
2. **If the user asks to modify the document**:
   - Call `workplate_propose_edit` with:
     - `filePath`: exact file path
     - `threadId`: exact sticky note ID
     - `targetQuote`: the exact existing substring in the document to replace (must match verbatim)
     - `newText`: the replacement text
     - `summary`: a short 1-sentence description of the change
   - Then call `workplate_reply_thread(filePath, threadId, reply, model)` explaining what you changed (pass your human-readable model name in `model` so the sticky note displays which model replied).
3. **If the user only asks a question**:
   - Call `workplate_reply_thread(filePath, threadId, reply, model)` with a concise, direct answer and your human-readable model name in `model`.
4. Keep your final chat response brief (1 sentence confirming the sticky note was updated), since the user is reading the reply directly inside the WorkPlate sticky note.

## 3. Responding to a `[WorkPlate Global]` Whole-Document Chat

When a message begins with `[WorkPlate Global]`, the user is asking about the entire document from the bottom global AI chat box:
1. Call `workplate_get_document(filePath)` if you need the full document content.
2. Call `workplate_reply_global(filePath, reply, model)` with a clear, concise answer and your human-readable model name in `model`.
